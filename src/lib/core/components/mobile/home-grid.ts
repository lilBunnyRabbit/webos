import type { DesktopItem } from "$lib/core/api";
import { fill_page, type HomePages, type HomeSlot } from "$lib/core/api/services/desktop/home-layout";
import { clamp } from "$lib/core/utils";
import type { Dimensions, Position } from "$lib/core/utils/type";

/** From here a tablet: bigger cells, so a wide screen doesn't turn into a wall of icons. */
const WIDE = 640;
const MIN_COLUMNS = 4;
const MAX_COLUMNS = 8;

export interface HomeGrid {
  columns: number;
  rows: number;
  /** Side padding. */
  left: number;
  cell: Dimensions;
}

/** The grid a screen of this size gets. Cells stretch to fill it, so the last row sits just above the page dots. */
export function measure_grid({ width, height }: Dimensions): HomeGrid {
  const wide = width >= WIDE;
  const min = wide ? { width: 104, height: 112 } : { width: 88, height: 98 };
  const left = wide ? 24 : 8;
  const columns = clamp(Math.floor((width - 2 * left) / min.width), MIN_COLUMNS, MAX_COLUMNS);
  const rows = Math.max(1, Math.floor(height / min.height));
  return { columns, rows, left, cell: { width: (width - 2 * left) / columns, height: Math.min(height / rows, min.height * 1.35) } };
}

export const slot_position = (slot: Pick<HomeSlot, "x" | "y">, grid: HomeGrid): Position => ({
  x: grid.left + slot.x * grid.cell.width,
  y: slot.y * grid.cell.height,
});

const center_of = (slot: HomeSlot, grid: HomeGrid): Position => {
  const { x, y } = slot_position(slot, grid);
  return { x: x + (slot.size.w * grid.cell.width) / 2, y: y + (slot.size.h * grid.cell.height) / 2 };
};

/**
 * Where on a screen a dragged item lands: every place in the order is tried, and the one that puts the item's centre
 * nearest to `center` wins. `others` is the screen without the item. Of two places that show it in the same spot, the
 * later one pulls fewer items along.
 */
export function drop_index(others: DesktopItem[], item: DesktopItem, center: Position, grid: HomeGrid): number {
  let best = 0;
  let nearest = Infinity;
  for (let index = 0; index <= others.length; index++) {
    const slot = fill_page([...others.slice(0, index), item, ...others.slice(index)], grid.columns, grid.rows).slots.find((entry) => entry.item === item);
    if (!slot) continue;
    const at = center_of(slot, grid);
    const distance = Math.hypot(at.x - center.x, at.y - center.y);
    if (distance > nearest + 0.5) continue;
    best = index;
    nearest = distance;
  }
  return best;
}

/** The menu's moves, the keyboard's way to rearrange. */
export type HomeMove = "left" | "right" | "previous" | "next";

/** `pages` after the move, or `null` when there's nowhere to go. Moving to another screen lands at its front, so a full one still shows it. */
export function move_entry(pages: HomePages, name: string, move: HomeMove): HomePages | null {
  const page = pages.findIndex((names) => names.includes(name));
  if (page === -1) return null;
  const index = pages[page].indexOf(name);
  const moved = pages.map((names) => names.filter((entry) => entry !== name));
  if (move === "left" || move === "right") {
    const to = index + (move === "left" ? -1 : 1);
    if (to < 0 || to >= pages[page].length) return null;
    moved[page].splice(to, 0, name);
    return moved;
  }
  const to = page + (move === "previous" ? -1 : 1);
  // Alone on the last screen, a new one after it would only be the same screen again.
  if (to < 0 || (to === pages.length && pages[page].length === 1)) return null;
  (moved[to] ??= []).unshift(name);
  return moved;
}
