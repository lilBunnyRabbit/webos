import kernel, {
  NotificationType,
  type AppId,
  type AppsService,
  type DesktopItem,
  type DialogsService,
  type MobileDesktopService,
  type NotificationsService,
} from "$lib/core/api";
import type { HomePages } from "$lib/core/api/services/desktop/home-layout";
import type { Position } from "$lib/core/utils/type";
import {
  ArrowLeft as ArrowLeftIcon,
  ArrowLineLeft as ArrowLineLeftIcon,
  ArrowLineRight as ArrowLineRightIcon,
  ArrowRight as ArrowRightIcon,
  ArrowSquareOut as ArrowSquareOutIcon,
  Info as InfoIcon,
  PencilSimple as PencilSimpleIcon,
  SquaresFour as SquaresFourIcon,
  Trash as TrashIcon,
} from "phosphor-svelte";
import { apply_style_choice, remove_item, rename_item, show_properties, style_item, uninstall_item } from "../desktop/desktop-actions";
import { uninstall_app } from "../apps/app-actions";
import { move_entry, type HomeMove } from "./home-grid";

const desktop = () => kernel.service<MobileDesktopService>("desktop");
const dialogs = () => kernel.service<DialogsService>("dialogs");
const apps = () => kernel.service<AppsService>("apps");
const notifications = () => kernel.service<NotificationsService>("notifications");

export const EDIT_HOME_ITEM = { id: "edit", label: "Edit home screen", icon: SquaresFourIcon };

const MOVES: { id: HomeMove; label: string; icon: typeof ArrowLeftIcon }[] = [
  { id: "left", label: "Move left", icon: ArrowLeftIcon },
  { id: "right", label: "Move right", icon: ArrowRightIcon },
  { id: "previous", label: "To previous screen", icon: ArrowLineLeftIcon },
  { id: "next", label: "To next screen", icon: ArrowLineRightIcon },
];

interface HomeItemMenuOptions {
  editing: boolean;
  /** The screens as shown, which a move saves. */
  pages: HomePages;
  on_edit: () => void;
  on_moved: () => void;
}

/**
 * The menu of a home entry or a widget: a right-click, or a tap in edit mode, where the moves stand in for the drag on a
 * keyboard. Rename, delete and properties are the desktop's own flows.
 */
export async function home_item_menu(item: DesktopItem, anchor: Position, { editing, pages, on_edit, on_moved }: HomeItemMenuOptions): Promise<void> {
  const shortcut = item.kind === "shortcut";
  const choice = await dialogs().menu(
    [
      { id: "open", label: "Open", icon: ArrowSquareOutIcon },
      ...(editing ? MOVES.map((move) => ({ ...move, disabled: !move_entry(pages, item.name, move.id) })) : [EDIT_HOME_ITEM]),
      ...style_item(item),
      { separator: true },
      { id: "rename", label: "Rename", icon: PencilSimpleIcon },
      { id: "delete", label: shortcut ? "Remove shortcut" : item.kind === "widget" ? "Remove widget" : "Delete", icon: TrashIcon, danger: true },
      ...uninstall_item(item),
      { separator: true },
      { id: "properties", label: "Properties", icon: InfoIcon },
    ],
    { anchor }
  );
  if (apply_style_choice(item, choice)) return;
  const move = MOVES.find((entry) => entry.id === choice);
  const moved = move && move_entry(pages, item.name, move.id);
  if (moved) {
    desktop().save_pages(moved);
    on_moved();
  } else if (choice === "open") desktop().open(item, { anchor });
  else if (choice === "edit") on_edit();
  else if (choice === "rename") rename_item(item);
  else if (choice === "delete") remove_item(item);
  else if (choice === "properties") show_properties(item);
  else if (choice === "uninstall" && (item.kind === "shortcut" || item.kind === "widget")) void uninstall_app(item.app_id, anchor);
}

/** Every installed app with a widget, as a menu. Resolves with the new entry's name, `null` without one. */
export async function add_widget_menu(anchor: Position): Promise<string | null> {
  const choices = apps()
    .listings({ installed: true })
    .filter((app) => app.widget);
  if (choices.length === 0) return null;
  const choice = await dialogs().menu(
    choices.map((app) => ({ id: app.id, label: app.name, icon: app.icon })),
    { anchor }
  );
  const app = choices.find((entry) => entry.id === choice);
  if (!app) return null;
  try {
    return await desktop().pin_widget(app.id, { label: app.name });
  } catch (reason) {
    notifications().notify(app.id, { type: NotificationType.ERROR, title: `Couldn't add the ${app.name} widget`, message: String(reason) });
    return null;
  }
}

/** The app list with checkboxes, loaded on first use. Resolves with the ticked apps in the order they were ticked. */
export async function pick_apps(): Promise<AppId[]> {
  const dialog = (await import("./add-apps-dialog.svelte")).default;
  const pinned = new Set(
    desktop()
      .items()
      .flatMap((item) => (item.kind === "shortcut" ? [item.app_id] : []))
  );
  return (await dialogs().show(dialog, { pinned })) ?? [];
}

/** Pins `id` to home. Resolves with the new entry's name, `null` after a failure, which it reports. */
export async function pin_app(id: AppId): Promise<string | null> {
  try {
    return await desktop().pin(id);
  } catch (reason) {
    notifications().notify(id, {
      type: NotificationType.ERROR,
      title: `Couldn't add ${apps().get(id)?.name ?? id} to the home screen`,
      message: String(reason),
    });
    return null;
  }
}
