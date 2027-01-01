import type { AppId, AppProps, AppsService, FilesService, Kernel, OpenOptions } from "$lib/core/api";
import { DEFAULT_SHORTCUTS, DesktopFolder } from "./folder.svelte";
import { arrange_pages, clean_pages, HOME_LAYOUT_PATH, parse_home_layout, serialize_home_layout, type HomePages } from "./home-layout";
import { LAYOUT_PATH } from "./layout";
import { LatestWriter } from "../files/latest-writer";
import type { DesktopItem, MobileDesktopService as IMobileDesktopService } from "./type";
import type { WidgetSize, WidgetStyle } from "../apps/type";
import { clamp_widget_size } from "../apps/widget";

export class MobileDesktopService implements IMobileDesktopService {
  name = "MobileDesktopService";
  description = "Home screen: /home/Desktop as screens of entries and widgets";
  inspector = () => import("./mobile-inspector.svelte");

  to_string(): string {
    return `MobileDesktopService: ${this.folder.entries.length} entries on ${this.arranged.length} screens`;
  }

  private files_service!: FilesService;
  private apps_service!: AppsService;

  constructor(private kernel: Kernel) {
    this.files_service = $derived(this.kernel.service<FilesService>("files"));
    this.apps_service = $derived(this.kernel.service<AppsService>("apps"));
  }

  private folder = new DesktopFolder({
    files: () => this.files_service,
    apps: () => this.apps_service,
    read_layout: async () => (await (await this.files_service.get_file(HOME_LAYOUT_PATH))?.text()) ?? null,
    seed: (folder) => this.seed(folder),
    loaded: (text) => {
      if (text === null) return;
      const { pages, migrated } = parse_home_layout(text);
      this.saved = pages;
      if (migrated) this.save(pages);
    },
  });

  private saved = $state.raw<HomePages>([]);
  private arranged = $derived(arrange_pages(this.folder.entries, this.saved));
  private writer = new LatestWriter(() => this.files_service, HOME_LAYOUT_PATH, "home screens");

  async init(): Promise<void> {
    await this.folder.init();
  }

  destroy(): void {
    this.folder.destroy();
  }

  /**
   * Runs only for an empty folder with no home layout. A desktop layout means the desktop was set up and then emptied on
   * purpose, so only the home layout is written. Otherwise this is a first boot on mobile: the default shortcuts go in.
   */
  private async seed(folder: DesktopFolder): Promise<void> {
    if (await this.files_service.get_file(LAYOUT_PATH)) {
      this.save([]);
      return this.writer.idle();
    }

    const order: string[] = [];
    for (const app_id of DEFAULT_SHORTCUTS) {
      const name = await folder.write_shortcut(app_id);
      if (name) order.push(name);
    }
    this.save([order]);
    await this.writer.idle();
  }

  private save(pages: HomePages): void {
    this.writer.write(serialize_home_layout(pages));
  }

  public items(): DesktopItem[] {
    return this.folder.entries;
  }

  public names(): string[] {
    return this.folder.names();
  }

  public pages(): DesktopItem[][] {
    return this.arranged;
  }

  /** Applies at once, writes in the background. */
  public save_pages(pages: HomePages): void {
    this.saved = clean_pages(pages, new Set(this.folder.names()));
    this.save(this.saved);
  }

  public async resize_widget(name: string, size: WidgetSize): Promise<boolean> {
    const entry = this.folder.get(name);
    if (entry?.kind !== "widget") return false;
    const limits = this.apps_service.get(entry.app_id)?.widget_size;
    if (!limits) return false;
    const next = clamp_widget_size(size, limits);
    if (next.w === entry.size.w && next.h === entry.size.h) return true;
    await this.folder.write_widget_size(name, next);
    return true;
  }

  public async set_widget_style(name: string, style: WidgetStyle): Promise<boolean> {
    const entry = this.folder.get(name);
    if (entry?.kind !== "widget") return false;
    if (entry.style !== style) await this.folder.write_widget_style(name, style);
    return true;
  }

  public async remove_item(name: string): Promise<void> {
    await this.folder.remove(name);
  }

  public async rename_item(name: string, new_name: string): Promise<void> {
    if (!this.folder.get(name) || name === new_name) return;

    // Both names hold the place until the rename's reload drops the old one, so the icon never leaves its screen.
    this.saved = this.arranged.map((page) => page.flatMap((entry) => (entry.name === name ? [name, new_name] : entry.name)));
    this.save(this.saved);
    await this.writer.idle();
    await this.folder.rename(name, new_name);
  }

  public async create_folder(name: string): Promise<void> {
    await this.folder.create_folder(name);
  }

  public async pin(app_id: AppId, props?: AppProps): Promise<string | null> {
    return this.folder.write_shortcut(app_id, props);
  }

  public async pin_widget(app_id: AppId, options: { label: string; props?: AppProps; size?: WidgetSize }): Promise<string | null> {
    return this.folder.write_widget(app_id, options);
  }

  public open(item: DesktopItem, options?: OpenOptions): void {
    this.folder.open(item, options);
  }
}
