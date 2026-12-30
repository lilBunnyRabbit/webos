<script lang="ts">
  import kernel, {
    NotificationType,
    Platform,
    ShortcutCategory,
    type AppsService,
    type DialogsService,
    type FilesService,
    type MenuItem,
    type NotificationsService,
    type SettingsService,
    type ShortcutsService,
  } from "$lib/core/api";
  import { FontRole } from "$lib/core/api/services/settings/type";
  import { Button, IconButton, Segmented, Select, Slider, Spinner, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { confirm_discard, get_app_context } from "$lib/core/contexts/app";
  import { is_system_path } from "$lib/core/api/services/files/hierarchy";
  import { base_name, file_stem, parent_path } from "$lib/core/api/services/files/path";
  import { print_html } from "$lib/core/utils/print";
  import { import_device_files } from "$lib/core/components/files/picker";
  import { pick_device_files } from "$lib/core/utils/device-file";
  import { download_blob } from "$lib/core/utils/download";
  import { encode_image, ImageFormat, save_image } from "$kit/utils/image";
  import {
    ArrowClockwise as ArrowClockwiseIcon,
    ArrowCounterClockwise as ArrowCounterClockwiseIcon,
    ArrowLeft as ArrowLeftIcon,
    ArrowsOutLineHorizontal as ArrowsOutLineHorizontalIcon,
    Camera as CameraIcon,
    CaretDown as CaretDownIcon,
    CaretLeft as CaretLeftIcon,
    CaretRight as CaretRightIcon,
    Devices as DevicesIcon,
    DownloadSimple as DownloadSimpleIcon,
    Eraser as EraserIcon,
    Export as ExportIcon,
    Eye as EyeIcon,
    FilePlus as FilePlusIcon,
    FloppyDisk as FloppyDiskIcon,
    FloppyDiskBack as FloppyDiskBackIcon,
    FolderOpen as FolderOpenIcon,
    Image as ImageIcon,
    Printer as PrinterIcon,
    Scan as ScanIcon,
    SlidersHorizontal as SlidersHorizontalIcon,
    TextAa as TextAaIcon,
    Trash as TrashIcon,
  } from "phosphor-svelte";
  import { onMount, untrack } from "svelte";
  import { build_face, build_family, build_variable, drawn_characters, family_name, has_alphabet, variable_blockers } from "./build";
  import { CHAR_SET_LABELS, set_characters, type CharSet } from "./charsets";
  import { FontEditor } from "./editor.svelte";
  import FontMakerCanvas from "./font-maker-canvas.svelte";
  import FontMakerFilmstrip from "./font-maker-filmstrip.svelte";
  import FontMakerGrid from "./font-maker-grid.svelte";
  import FontMakerPreview from "./font-maker-preview.svelte";
  import FontMakerScan from "./font-maker-scan.svelte";
  import FontMakerSettings from "./font-maker-settings.svelte";
  import { EXTENSION, serialize_project } from "./format";
  import { project_file_name, read_project, with_extension, write_file } from "./io";
  import {
    add_stroke,
    clamp_nudge,
    clear_guides,
    clear_strokes,
    create_project,
    glyph_of,
    has_guides,
    fallback_layer,
    is_redrawn,
    layer_strokes,
    layer_weight,
    MAX_STROKE_WIDTH,
    MIN_STROKE_WIDTH,
    project_faces,
    REGULAR_LAYER,
    regular_weight,
    reset_layer,
    reset_spacing,
    set_guides,
    set_stroke_width,
    stroke_width,
    style_name,
    update_glyph,
    WEIGHT_NAMES,
    type Face,
    type FontProject,
    type Layer,
  } from "./model";
  import { PressureMode } from "./pressure";
  import { empty_storage, storage_schema } from "./storage";
  import { find_marks } from "./scan";
  import type { Quad } from "$kit/utils/perspective";
  import { load_scan, scan_guides, type ScanImage } from "./scan-image";
  import { draw_template, PAGE, PNG_DPI, template_html, template_layout } from "./template";
  import { report_error } from "$kit/utils/report-error";

  const { path: initial_path }: { path?: string } = $props();
  const { app_id, window_id, window: win, storage, achievements } = get_app_context();

  const notifications = $derived(kernel.service<NotificationsService>("notifications"));
  const shortcuts = $derived(kernel.service<ShortcutsService>("shortcuts"));
  const dialogs = $derived(kernel.service<DialogsService>("dialogs"));
  const apps = $derived(kernel.service<AppsService>("apps"));

  const prefs = storage.file("storage.json", empty_storage(), storage_schema);
  const PRESSURE_OPTIONS = [
    { value: PressureMode.EVEN, label: "Even" },
    { value: PressureMode.SPEED, label: "Speed" },
  ];
  const popover = $props.id();
  const mobile = kernel.platform === Platform.MOBILE;

  const editor = new FontEditor(create_project());

  let file_path = $state<string | null>(null);
  let loading = $state(false);
  let pane = $state<"grid" | "editor">("grid");
  let scan = $state.raw<{ image: ScanImage; found: Quad | null; set: CharSet } | null>(null);
  let scanning = $state(false);
  let width_draft = $state<number | null>(null);

  let layer_key = $state("");

  const project = $derived(editor.project);
  const file_name = $derived(file_path ? base_name(file_path) : project_file_name(project.name));
  const read_only = $derived(file_path !== null && is_system_path(file_path));
  const glyph = $derived(glyph_of(project, editor.char));
  const drawn = $derived(drawn_characters(project).length);
  const width = $derived(width_draft ?? stroke_width(project));
  const layers = $derived(layer_options(project));
  const layer = $derived(layers.find((option) => option.value === layer_key) ?? layers.find((option) => option.layer.kind === "regular")!);
  const layer_scale = $derived(project.weights.find((item) => item.weight === layer_weight(project, layer.layer))?.scale ?? 1);
  const canvas_width = $derived(Math.max(1, Math.round(width * layer_scale)));
  const canvas_glyph = $derived({ ...glyph, strokes: layer_strokes(glyph, layer.layer) });
  const redrawn = $derived(is_redrawn(glyph, layer.layer));
  const fallback = $derived(fallback_name(fallback_layer(glyph, layer.layer)));

  function layer_options(current: FontProject): { value: string; label: string; layer: Layer }[] {
    const regular = regular_weight(current);
    const options = current.weights.map((item) => ({
      value: String(item.weight),
      label: `${WEIGHT_NAMES[item.weight] ?? item.weight} ${item.weight}`,
      layer: item.weight === regular ? REGULAR_LAYER : ({ kind: "weight", weight: item.weight } as Layer),
    }));
    if (current.italic) {
      for (const item of current.weights) {
        options.push({
          value: `italic:${item.weight}`,
          label: `${style_name(item.weight, true)} ${item.weight}`,
          layer: item.weight === regular ? { kind: "italic" } : { kind: "italic", weight: item.weight },
        });
      }
    }
    return options;
  }

  function fallback_name(target: Layer): string {
    if (target.kind === "italic") return "Italic";
    if (target.kind === "weight") return WEIGHT_NAMES[target.weight] ?? String(target.weight);
    return "regular";
  }
  const nudged = $derived(!!glyph.lsb || !!glyph.rsb);
  const code = $derived(`U+${editor.char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`);

  $effect(() => win.set_title(file_name));
  $effect(() => win.set_dirty(editor.dirty, { save }));
  $effect(() =>
    win.on_back(() => {
      if (scan) return close_scan(), true;
      if (pane === "editor") return (pane = "grid"), true;
      return false;
    })
  );

  async function discard_ok(): Promise<boolean> {
    return !editor.dirty || confirm_discard(win, file_name);
  }

  let open_request = 0;

  async function load(path: string) {
    const id = ++open_request;
    loading = true;
    try {
      const opened = await read_project(path);
      if (id !== open_request) return;
      editor.load(opened, true);
      file_path = path;
      pane = "grid";
    } catch (reason) {
      if (id === open_request) report_error(app_id, `Couldn't open ${base_name(path)}`, reason);
    } finally {
      if (id === open_request) loading = false;
    }
  }

  async function open_device() {
    try {
      const [path] = await import_device_files([EXTENSION]);
      if (path && (await discard_ok())) await load(path);
    } catch (reason) {
      report_error(app_id, "Couldn't open the file", reason);
    }
  }

  async function open() {
    if (!(await discard_ok())) return;
    const chosen = await win.pick_file({
      accept: [EXTENSION],
      start_path: file_path ? parent_path(file_path) : undefined,
      title: "Open in Font Maker",
    });
    if (chosen) await load(chosen);
  }

  async function create() {
    if (!(await discard_ok())) return;
    editor.load(create_project(), true);
    file_path = null;
    pane = "grid";
  }

  async function write(path: string): Promise<boolean> {
    const snapshot = editor.project;
    try {
      await write_file(path, serialize_project(snapshot));
      file_path = path;
      editor.mark_saved(snapshot);
      notifications.notify(app_id, { title: "Font project saved", message: path });
      return true;
    } catch (reason) {
      report_error(app_id, "Couldn't save the font project", reason);
      return false;
    }
  }

  async function save_as(): Promise<boolean> {
    const path = await win.pick_save({
      name: file_name,
      accept: [EXTENSION],
      start_path: file_path && !read_only ? parent_path(file_path) : "/home",
      title: "Save font project",
    });
    return path ? write(with_extension(path, EXTENSION)) : false;
  }

  function save(): Promise<boolean> {
    return file_path && !read_only ? write(file_path) : save_as();
  }

  function download() {
    download_blob(new Blob([serialize_project(editor.project)]), file_name);
  }

  function has_ink(): boolean {
    if (drawn) return true;
    notifications.notify(app_id, { type: NotificationType.WARNING, title: "Nothing to export yet", message: "Draw at least one character first." });
    return false;
  }

  const safe_name = (name: string) => name.replace(/[\\/:*?"<>|]/g, "-").trim() || "Untitled";

  interface FontFile {
    name: string;
    extension: ".ttf" | ".ttc";
    snapshot: FontProject;
    build: () => Uint8Array<ArrayBuffer>;
  }

  const font_type = ({ extension }: FontFile) => (extension === ".ttc" ? "font/collection" : "font/ttf");
  const font_blob = (font: FontFile) => new Blob([font.build()], { type: font_type(font) });

  function report_font(snapshot: FontProject) {
    achievements.achieve("first-font");
    if (has_alphabet(snapshot)) achievements.achieve("alphabet");
  }

  function download_font(font: FontFile): boolean {
    try {
      download_blob(font_blob(font), `${font.name}${font.extension}`);
      report_font(font.snapshot);
      return true;
    } catch (reason) {
      report_error(app_id, "Couldn't export the font", reason);
      return false;
    }
  }

  async function save_font(font: FontFile): Promise<boolean> {
    const { name, extension, snapshot } = font;
    const path = await win.pick_save({
      name: `${name}${extension}`,
      accept: [extension, font_type(font)],
      start_path: file_path && !read_only ? parent_path(file_path) : "/home",
      title: "Export font",
    });
    if (!path) return false;
    const target = with_extension(path, extension);
    try {
      await write_file(target, font_blob(font));
      notifications.notify(app_id, {
        title: "Font exported",
        message: `${drawn} ${drawn === 1 ? "character" : "characters"} · ${target}`,
        actions: [{ label: "Open", on_click: () => void apps.open(target) }],
      });
      report_font(snapshot);
      return true;
    } catch (reason) {
      report_error(app_id, "Couldn't export the font", reason);
      return false;
    }
  }

  async function export_variable(snapshot: FontProject, italic: boolean, deliver: (font: FontFile) => boolean | Promise<boolean>) {
    const blocked = variable_blockers(snapshot, italic);
    if (blocked.length) {
      notifications.notify(app_id, {
        type: NotificationType.WARNING,
        title: "Can't make a variable font",
        message: `These letters are redrawn with a different number of strokes than the regular ones: ${blocked.join(" ")}. Redraw them with the same strokes, or pick Use regular.`,
      });
      return;
    }
    const stem = safe_name(file_stem(file_name) || project.name);
    const done = await deliver({ name: italic ? `${stem}-Italic-VF` : `${stem}-VF`, extension: ".ttf", snapshot, build: () => build_variable(snapshot, italic) });
    if (done) achievements.achieve("variable");
  }

  async function use_as_app_font(role: FontRole) {
    const snapshot = editor.project;
    try {
      const family = family_name(snapshot);
      const file = new File([build_family(snapshot)], `${safe_name(family)}.ttc`, { type: "font/collection" });
      await kernel.service<SettingsService>("settings").use_font(role, file);
      notifications.notify(app_id, { title: role === FontRole.SANS ? `${family} is the UI font` : `${family} is the code font`, message: "Change it back in Settings › Text & interface." });
      achievements.achieve("own-hand");
    } catch (reason) {
      report_error(app_id, "Couldn't use the font", reason);
    }
  }

  async function export_menu(event: MouseEvent) {
    const faces = project_faces(project);
    const single = project.weights.length < 2;
    const face_id = (face: Face) => `face:${face.weight}:${face.italic ? "i" : ""}`;
    const fonts = (prefix: "" | "save:"): MenuItem[] => [
      { id: `${prefix}family`, label: prefix ? "Font family (.ttc)" : "Download font family (.ttc)", icon: prefix ? undefined : DownloadSimpleIcon },
      { label: prefix ? "One face (.ttf)" : "Download one face (.ttf)", items: faces.map((face) => ({ id: `${prefix}${face_id(face)}`, label: style_name(face.weight, face.italic) })) },
      {
        label: prefix ? "Variable font (.ttf)" : "Download variable font (.ttf)",
        items: [
          { id: `${prefix}variable:upright`, label: "Upright", disabled: single },
          ...(project.italic ? [{ id: `${prefix}variable:italic`, label: "Italic", disabled: single }] : []),
        ],
      },
    ];
    const picked = await dialogs.menu(
      [
        ...fonts(""),
        { separator: true },
        { label: "Save to WebOS files", icon: FloppyDiskIcon, items: fonts("save:") },
        {
          label: "Use as app font",
          icon: TextAaIcon,
          items: [
            { id: "app:sans", label: "UI font" },
            { id: "app:mono", label: "Code font" },
          ],
        },
      ],
      { anchor: anchor_of(event) }
    );
    if (!picked || !has_ink()) return;
    const saving = picked.startsWith("save:");
    const choice = saving ? picked.slice(5) : picked;
    const deliver = saving ? save_font : download_font;
    const snapshot = editor.project;
    const stem = safe_name(file_stem(file_name) || project.name);
    if (choice === "family") void deliver({ name: stem, extension: ".ttc", snapshot, build: () => build_family(snapshot) });
    else if (choice.startsWith("face:")) {
      const face = faces.find((item) => face_id(item) === choice)!;
      const name = `${stem}-${style_name(face.weight, face.italic).replaceAll(" ", "")}`;
      void deliver({ name, extension: ".ttf", snapshot, build: () => build_face(snapshot, face) });
    } else if (choice.startsWith("variable:")) void export_variable(snapshot, choice === "variable:italic", deliver);
    else if (choice === "app:sans") void use_as_app_font(FontRole.SANS);
    else if (choice === "app:mono") void use_as_app_font(FontRole.MONO);
  }

  async function print_template(set: CharSet) {
    try {
      await print_html(template_html(template_layout(set), project.metrics, project.name), { title: `${project.name} ${CHAR_SET_LABELS[set]} template` });
    } catch (reason) {
      report_error(app_id, "Couldn't print the template", reason);
    }
  }

  function template_canvas(set: CharSet): OffscreenCanvas {
    const scale = PNG_DPI / 25.4;
    const canvas = new OffscreenCanvas(Math.round(PAGE.width * scale), Math.round(PAGE.height * scale));
    draw_template(canvas.getContext("2d")!, template_layout(set), project.metrics, project.name);
    return canvas;
  }

  const template_name = (set: CharSet) => `${project.name} ${CHAR_SET_LABELS[set]} template.png`;

  async function download_template(set: CharSet) {
    try {
      download_blob(await encode_image(template_canvas(set), ImageFormat.PNG), template_name(set));
    } catch (reason) {
      report_error(app_id, "Couldn't make the template", reason);
    }
  }

  async function save_template(set: CharSet) {
    await save_image({
      app_id,
      window: win,
      canvas: template_canvas(set),
      name: template_name(set),
      format: ImageFormat.PNG,
      start_path: file_path && !read_only ? parent_path(file_path) : "/home",
    });
  }

  async function start_scan(source: "camera" | "device" | "files") {
    let blob: Blob | null = null;
    if (source === "files") {
      const chosen = await win.pick_file({ accept: ["image/*"], title: "Scan a filled-in sheet" });
      if (chosen) blob = await kernel.service<FilesService>("files").get_file(chosen);
    } else if (source === "camera") blob = (await pick_device_files({ accept: ["image/*"], capture: "environment" }))[0] ?? null;
    else blob = (await pick_device_files({ accept: ["image/*"] }))[0] ?? null;
    if (!blob) return;
    scanning = true;
    try {
      const image = await load_scan(blob);
      close_scan();
      const current = set_characters(project.sets[0]).includes(editor.char) ? project.sets[0] : (project.sets.find((set) => set_characters(set).includes(editor.char)) ?? project.sets[0]);
      scan = { image, found: find_marks(image.gray), set: current };
    } catch (reason) {
      report_error(app_id, "Couldn't read the picture", reason);
    } finally {
      scanning = false;
    }
  }

  function close_scan() {
    if (scan) URL.revokeObjectURL(scan.image.url);
    scan = null;
  }

  async function apply_scan(set: CharSet, corners: Quad) {
    if (!scan) return;
    scanning = true;
    try {
      const guides = await scan_guides(scan.image.gray, corners, set);
      close_scan();
      if (!guides.size) {
        notifications.notify(app_id, { type: NotificationType.WARNING, title: "No handwriting found", message: "No box on the sheet had writing in it. Check the corners and the sheet." });
        return;
      }
      editor.apply((value) => set_guides(value, guides));
      notifications.notify(app_id, { title: guides.size === 1 ? "1 guide added" : `${guides.size} guides added`, message: "Trace over each one with strokes." });
    } catch (reason) {
      report_error(app_id, "Couldn't read the sheet", reason);
    } finally {
      scanning = false;
    }
  }

  async function remove_guides() {
    const ok = await win.confirm("Clear all guides?", { detail: "The scanned pictures behind each box are removed. Your strokes stay.", confirm_label: "Clear guides", danger: true });
    if (ok) editor.apply(clear_guides);
  }

  async function clear_glyph() {
    editor.apply((value) => clear_strokes(value, editor.char, layer.layer));
  }

  function nudge(side: "lsb" | "rsb", delta: number) {
    editor.apply((value) => update_glyph(value, editor.char, (item) => ({ ...item, [side]: clamp_nudge((item[side] ?? 0) + delta) })));
  }

  function commit_width(event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    width_draft = null;
    editor.apply((current) => set_stroke_width(current, value));
  }

  function select(char: string) {
    editor.char = char;
    pane = "editor";
  }

  function anchor_of(event: MouseEvent) {
    const target = event.currentTarget;
    if (!(target instanceof Element)) return { x: event.clientX, y: event.clientY };
    const box = target.getBoundingClientRect();
    return { x: box.left, y: box.bottom + 4 };
  }

  async function file_menu(event: MouseEvent) {
    const per_set = (prefix: string) => project.sets.map((set) => ({ id: `${prefix}:${set}`, label: CHAR_SET_LABELS[set] }));
    const choice = await dialogs.menu(
      [
        { id: "new", label: "New font", icon: FilePlusIcon },
        { id: "open-device", label: "Open from this device…", icon: DevicesIcon },
        { id: "open", label: "Open from WebOS files…", icon: FolderOpenIcon, shortcut: "Mod+O" },
        { id: "save", label: "Save", icon: FloppyDiskIcon, shortcut: "Mod+S" },
        { id: "save-as", label: "Save as…", icon: FloppyDiskBackIcon, shortcut: "Mod+Shift+S" },
        { id: "download", label: "Download project", icon: DownloadSimpleIcon },
        { separator: true },
        { label: "Print template", icon: PrinterIcon, items: per_set("print") },
        { label: "Download template as PNG", icon: ImageIcon, items: per_set("png") },
        { label: "Save template to WebOS files", icon: FloppyDiskIcon, items: per_set("save-png") },
        ...(has_guides(project) ? [{ separator: true as const }, { id: "clear-guides", label: "Clear guides", icon: TrashIcon, danger: true }] : []),
      ],
      { anchor: anchor_of(event) }
    );
    if (!choice) return;
    if (choice === "new") void create();
    else if (choice === "open") void open();
    else if (choice === "save") void save();
    else if (choice === "save-as") void save_as();
    else if (choice === "open-device") void open_device();
    else if (choice === "download") download();
    else if (choice === "clear-guides") void remove_guides();
    else if (choice.startsWith("print:")) void print_template(choice.slice(6) as CharSet);
    else if (choice.startsWith("png:")) void download_template(choice.slice(4) as CharSet);
    else if (choice.startsWith("save-png:")) void save_template(choice.slice(9) as CharSet);
  }

  async function scan_menu(event: MouseEvent) {
    const choice = await dialogs.menu(
      [
        ...(mobile ? [{ id: "camera", label: "Take a photo", icon: CameraIcon }] : []),
        { id: "device", label: mobile ? "Choose a picture" : "From this device…", icon: DevicesIcon },
        { id: "files", label: "From files…", icon: FolderOpenIcon },
      ],
      { anchor: anchor_of(event) }
    );
    if (choice === "camera" || choice === "device" || choice === "files") void start_scan(choice);
  }

  onMount(() => {
    const path = untrack(() => initial_path);
    if (path) void load(path);
    return () => close_scan();
  });

  $effect(() => {
    const scoped = (id: string, keys: string, label: string, run: () => void) =>
      shortcuts.register({ id: `font-maker.${id}`, keys, label, category: ShortcutCategory.APP, window: window_id, run });
    const disposers = [
      scoped("undo", "mod+z", "Undo", () => editor.undo()),
      scoped("redo", "mod+shift+z", "Redo", () => editor.redo()),
      scoped("redo-alt", "mod+y", "Redo", () => editor.redo()),
      scoped("open", "mod+o", "Open…", open),
      scoped("save", "mod+s", "Save", save),
      scoped("save-as", "mod+shift+s", "Save as…", save_as),
      scoped("previous", "[", "Previous character", () => editor.step(-1)),
      scoped("next", "]", "Next character", () => editor.step(1)),
    ];
    return () => disposers.forEach((dispose) => dispose());
  });
</script>

<div class="font-maker relative grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] bg-background" data-pane={pane}>
  <Toolbar class="flex-nowrap gap-1">
    <Button size="sm" variant="quiet" class="max-w-40 min-w-0 shrink gap-1 pr-1.5" title={file_path ?? "Not saved yet"} onclick={file_menu}>
      <span class="min-w-0 truncate">{mobile ? file_stem(file_name) : "File"}</span>
      {#if mobile && editor.dirty}<span class="size-2 shrink-0 rounded-full bg-primary"></span>{/if}
      <CaretDownIcon weight="bold" class="size-3 shrink-0 opacity-65" />
    </Button>
    <IconButton label="Undo (Mod+Z)" size="sm" class="shrink-0" disabled={!editor.undoable} onclick={() => editor.undo()}><ArrowCounterClockwiseIcon weight="bold" /></IconButton>
    <IconButton label="Redo (Mod+Shift+Z)" size="sm" class="shrink-0" disabled={!editor.redoable} onclick={() => editor.redo()}><ArrowClockwiseIcon weight="bold" /></IconButton>
    <div class="flex-1"></div>
    <IconButton label="Scan a filled-in sheet" size="sm" class="shrink-0" disabled={scanning} onclick={scan_menu}><ScanIcon weight="bold" /></IconButton>
    <IconButton label="Font settings" size="sm" class="shrink-0" popovertarget="settings-{popover}" style="anchor-name: --settings-{popover}"><SlidersHorizontalIcon weight="bold" /></IconButton>
    <Button size="sm" class="shrink-0 gap-1 pr-1.5" aria-label="Export" onclick={export_menu}>
      <ExportIcon weight="bold" /><span class="hidden @md:inline">Export</span><CaretDownIcon weight="bold" class="size-3 opacity-65" />
    </Button>
  </Toolbar>

  <div class="body grid min-h-0">
    <div class="grid-pane @container min-h-0 overflow-y-auto">
      <FontMakerGrid {project} selected={editor.char} onselect={select} />
    </div>

    <section class="editor-pane flex min-h-0 flex-col gap-2 overflow-y-auto border-foreground/8 bg-background-light p-3" aria-label="Editing {editor.char}">
      <div class="flex items-center gap-1">
        <IconButton label="All characters" size="sm" class="back shrink-0" onclick={() => (pane = "grid")}><ArrowLeftIcon weight="bold" /></IconButton>
        <IconButton label="Previous character ([)" size="sm" class="shrink-0" onclick={() => editor.step(-1)}><CaretLeftIcon weight="bold" /></IconButton>
        <span class="w-10 text-center text-xl leading-none">{editor.char}</span>
        <IconButton label="Next character (])" size="sm" class="shrink-0" onclick={() => editor.step(1)}><CaretRightIcon weight="bold" /></IconButton>
        <span class="ml-1 font-mono text-2xs text-foreground/65 tabular-nums">{code}</span>
        <div class="flex-1"></div>
        {#if glyph.guide}
          <IconButton label="Show guide" size="sm" pressed={prefs.value["show-guide"]} onclick={() => (prefs.value["show-guide"] = !prefs.value["show-guide"])}><EyeIcon weight="bold" /></IconButton>
        {/if}
        <Button size="sm" variant="quiet" aria-label="Undo" disabled={!editor.undoable} onclick={() => editor.undo()}><ArrowCounterClockwiseIcon weight="bold" /><span class="hidden @min-[22rem]:inline">Undo</span></Button>
        <Button size="sm" variant="quiet" aria-label="Clear" disabled={!canvas_glyph.strokes.length} onclick={clear_glyph}><EraserIcon weight="bold" /><span class="hidden @min-[22rem]:inline">Clear</span></Button>
      </div>

      {#if layers.length > 1}
        <div class="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1 text-ui">
          <Select size="sm" class="w-44" aria-label="Face to draw" options={layers.map(({ value, label }) => ({ value, label }))} value={layer.value} onchange={(event) => (layer_key = event.currentTarget.value)} />
          {#if layer.layer.kind !== "regular"}
            {#if redrawn}
              <span class="text-foreground/65">Redrawn for {layer.label}</span>
              <Button size="sm" variant="quiet" onclick={() => editor.apply((value) => reset_layer(value, editor.char, layer.layer))}><ArrowCounterClockwiseIcon weight="bold" />Use {fallback}</Button>
            {:else}
              <span class="min-w-0 flex-1 text-2xs text-foreground/65">Shows the {fallback} strokes; drawing here redraws {editor.char} for {layer.label}.</span>
            {/if}
          {/if}
        </div>
      {/if}

      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label class="flex min-w-40 flex-1 items-center gap-2 text-ui">
          <span class="text-foreground/65">Width</span>
          <Slider
            size="sm"
            min={MIN_STROKE_WIDTH}
            max={MAX_STROKE_WIDTH}
            step={2}
            value={width}
            class="flex-1"
            oninput={(event) => (width_draft = Number(event.currentTarget.value))}
            onchange={commit_width}
          />
          <span class="w-7 text-right font-mono text-2xs tabular-nums">{width}</span>
        </label>
        <div class="flex items-center gap-1">
          <Segmented size="sm" label="Mouse and touch line" options={PRESSURE_OPTIONS} bind:value={prefs.value.pressure} />
          <IconButton label="Edit spacing" size="sm" class="shrink-0" pressed={prefs.value["edit-spacing"]} onclick={() => (prefs.value["edit-spacing"] = !prefs.value["edit-spacing"])}><ArrowsOutLineHorizontalIcon weight="bold" /></IconButton>
        </div>
      </div>

      <div class="canvas-wrap min-h-48 overflow-hidden rounded-lg bg-background ring-1 ring-foreground/8">
        <FontMakerCanvas
          char={editor.char}
          glyph={canvas_glyph}
          metrics={project.metrics}
          width={canvas_width}
          pressure_mode={prefs.value.pressure}
          edit_spacing={prefs.value["edit-spacing"]}
          show_guide={prefs.value["show-guide"]}
          onstroke={(stroke) => editor.apply((value) => add_stroke(value, editor.char, stroke, layer.layer))}
          onundo={() => editor.undo()}
          onnudge={(lsb, rsb) => editor.apply((value) => update_glyph(value, editor.char, (item) => ({ ...item, lsb, rsb })))}
        />
      </div>

      <FontMakerFilmstrip {project} characters={editor.characters} selected={editor.char} onselect={(char) => (editor.char = char)} />

      {#if prefs.value["edit-spacing"]}
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-ui">
          <span class="flex items-center gap-1">
            <span class="text-foreground/65">Left</span>
            <Button size="sm" variant="quiet" aria-label="Tighter on the left" onclick={() => nudge("lsb", -10)}>−</Button>
            <span class="w-9 text-center font-mono text-2xs tabular-nums">{glyph.lsb ?? 0}</span>
            <Button size="sm" variant="quiet" aria-label="Looser on the left" onclick={() => nudge("lsb", 10)}>+</Button>
          </span>
          <span class="flex items-center gap-1">
            <span class="text-foreground/65">Right</span>
            <Button size="sm" variant="quiet" aria-label="Tighter on the right" onclick={() => nudge("rsb", -10)}>−</Button>
            <span class="w-9 text-center font-mono text-2xs tabular-nums">{glyph.rsb ?? 0}</span>
            <Button size="sm" variant="quiet" aria-label="Looser on the right" onclick={() => nudge("rsb", 10)}>+</Button>
          </span>
          {#if nudged}
            <Button size="sm" variant="quiet" onclick={() => editor.apply((value) => reset_spacing(value, editor.char))}><ArrowCounterClockwiseIcon weight="bold" />Reset to auto</Button>
        {/if}
      </div>
      {/if}

      <FontMakerPreview {project} bind:sample={prefs.value.sample} onchange={(change) => editor.apply(change)} />
    </section>

    {#if loading}
      <div class="absolute inset-0 grid place-items-center bg-background-darker/70"><Spinner label="Opening font project" /></div>
    {/if}
  </div>

  <StatusBar>
    <span>{drawn} drawn</span>
    <span class="hidden @sm:inline">{project.name}</span>
    <span class="hidden @md:inline">{project.sets.map((set) => CHAR_SET_LABELS[set]).join(", ")}</span>
  </StatusBar>

  {#if scan}
    <FontMakerScan
      scan={scan.image}
      found={scan.found}
      sets={project.sets}
      set={scan.set}
      busy={scanning}
      onapply={apply_scan}
      oncancel={close_scan}
    />
  {/if}
</div>

<FontMakerSettings id="settings-{popover}" anchor="--settings-{popover}" {project} onchange={(change) => editor.apply(change)} />

<style>
  .body {
    grid-template-columns: minmax(0, 1fr);
  }

  .font-maker[data-pane="editor"] .grid-pane,
  .font-maker[data-pane="grid"] .editor-pane {
    display: none;
  }

  .canvas-wrap {
    container-type: size;
    flex: 1 0 auto;
    aspect-ratio: 11 / 10;
    max-height: 100%;
  }

  @container (width >= 44rem) {
    .canvas-wrap {
      flex: 1 1 0%;
      aspect-ratio: auto;
    }

    .body {
      grid-template-columns: minmax(16rem, 1fr) minmax(22rem, 1.15fr);
    }

    .font-maker[data-pane] .grid-pane,
    .font-maker[data-pane] .editor-pane {
      display: flex;
    }

    .font-maker[data-pane] .grid-pane {
      display: block;
    }

    .editor-pane {
      border-left-width: 1px;
    }

    .editor-pane :global(.back) {
      display: none;
    }
  }
</style>
