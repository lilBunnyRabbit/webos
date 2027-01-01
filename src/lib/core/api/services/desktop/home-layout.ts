import { z } from "zod";
import { LAYOUT_DIRECTORY } from "./layout";
import type { DesktopItem } from "./type";
import type { WidgetSize } from "../apps/type";

/** The mobile home's arrangement of `/home/Desktop` (ADR-106). Separate from the desktop's cells: neither maps onto the other. */
export const HOME_LAYOUT_FILE = "home-layout.json";
export const HOME_LAYOUT_PATH = `${LAYOUT_DIRECTORY}/${HOME_LAYOUT_FILE}`;
const HOME_LAYOUT_VERSION = 2;

const home_layout_schema = z.object({ version: z.literal(HOME_LAYOUT_VERSION), pages: z.array(z.array(z.string())) });

/** The list home's single order, and the dock of the grid home before it. Read once to migrate, never written. */
const list_layout_schema = z.object({ version: z.literal(1), order: z.array(z.string()), dock: z.array(z.string()).optional() });

/** Entry names per screen, in order. */
export type HomePages = string[][];

export interface ParsedHomeLayout {
  pages: HomePages;
  /** The file was version 1 and needs writing back. */
  migrated: boolean;
}

/** Unknown version or a corrupt file means no saved screens: every entry shows in folder order. */
export function parse_home_layout(text: string): ParsedHomeLayout {
  try {
    const json: unknown = JSON.parse(text);
    const saved = home_layout_schema.safeParse(json);
    if (saved.success) return { pages: saved.data.pages, migrated: false };
    const list = list_layout_schema.safeParse(json);
    if (list.success) return { pages: clean_pages([[...list.data.order, ...(list.data.dock ?? [])]]), migrated: true };
  } catch {
    // Not JSON: same as an unknown version.
  }
  return { pages: [], migrated: false };
}

export function serialize_home_layout(pages: HomePages): string {
  return JSON.stringify({ version: HOME_LAYOUT_VERSION, pages }, null, 2);
}

/** Without repeated names and empty screens; with `known`, without names it lacks too. */
export function clean_pages(pages: HomePages, known?: ReadonlySet<string>): HomePages {
  const placed = new Set<string>();
  return pages
    .map((page) =>
      page.filter((name) => {
        if (placed.has(name) || (known && !known.has(name))) return false;
        placed.add(name);
        return true;
      })
    )
    .filter((page) => page.length > 0);
}

/** The saved screens as entries. Gone names and the screens they emptied are skipped; entries no screen knows end the last one. */
export function arrange_pages(entries: DesktopItem[], pages: HomePages): DesktopItem[][] {
  const by_name = new Map(entries.map((entry) => [entry.name, entry]));
  const arranged = clean_pages(pages, new Set(by_name.keys())).map((page) => page.map((name) => by_name.get(name)!));
  const placed = new Set(arranged.flat());
  const unknown = entries.filter((entry) => !placed.has(entry));
  if (unknown.length === 0) return arranged;
  const last = arranged.pop() ?? [];
  return [...arranged, [...last, ...unknown]];
}

export interface HomeSlot {
  item: DesktopItem;
  /** Top-left cell on its screen, 0-based. */
  x: number;
  y: number;
  size: WidgetSize;
}

/** A widget's cells on a screen of `columns × rows`, cut to fit; everything else is one cell. */
export function home_span(item: DesktopItem, columns: number, rows: number): WidgetSize {
  if (item.kind !== "widget") return { w: 1, h: 1 };
  return { w: Math.max(1, Math.min(item.size.w, columns)), h: Math.max(1, Math.min(item.size.h, rows)) };
}

/**
 * Fills one screen in order, the way CSS grid's sparse auto-placement would: the cursor only moves forward, so icons
 * after a widget fill the cells beside it but never a gap before it, and the order the user set is the order on screen.
 * From the first item that fits nowhere on, everything is `rest`.
 */
export function fill_page(items: DesktopItem[], columns: number, rows: number): { slots: HomeSlot[]; rest: DesktopItem[] } {
  const slots: HomeSlot[] = [];
  const taken = new Set<number>();
  const cells = (x: number, y: number, size: WidgetSize) =>
    Array.from({ length: size.w * size.h }, (_, index) => (y + Math.floor(index / size.w)) * columns + x + (index % size.w));
  let cursor = 0;

  for (const [index, item] of items.entries()) {
    const size = home_span(item, columns, rows);
    let spot = cursor;
    for (; spot < columns * rows; spot++) {
      const x = spot % columns;
      const y = Math.floor(spot / columns);
      if (x + size.w <= columns && y + size.h <= rows && cells(x, y, size).every((cell) => !taken.has(cell))) break;
    }
    if (spot >= columns * rows) return { slots, rest: items.slice(index) };
    const x = spot % columns;
    const y = Math.floor(spot / columns);
    for (const cell of cells(x, y, size)) taken.add(cell);
    slots.push({ item, x, y, size });
    cursor = spot + size.w;
  }
  return { slots, rest: [] };
}

/** Every screen filled; what doesn't fit one goes to the front of the next, or to new screens at the end. */
export function pack_pages(pages: DesktopItem[][], columns: number, rows: number): HomeSlot[][] {
  if (columns < 1 || rows < 1) return [];
  const packed: HomeSlot[][] = [];
  let carry: DesktopItem[] = [];
  for (let index = 0; index < pages.length || carry.length > 0; index++) {
    const { slots, rest } = fill_page([...carry, ...(pages[index] ?? [])], columns, rows);
    packed.push(slots);
    carry = rest;
  }
  return packed;
}
