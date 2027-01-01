import { describe, expect, it } from "vitest";
import { arrange_pages, pack_pages, parse_home_layout, serialize_home_layout } from "./home-layout";
import type { DesktopItem } from "./type";

const dir = (name: string): DesktopItem => ({ kind: "directory", name });
const widget = (name: string, w: number, h: number): DesktopItem => ({ kind: "widget", name, label: name, app_id: name, size: { w, h }, style: "card" });
const names = (pages: DesktopItem[][]) => pages.map((page) => page.map((item) => item.name));
const cells = (pages: ReturnType<typeof pack_pages>) => pages.map((page) => page.map(({ item, x, y }) => `${item.name}@${x},${y}`));

describe("arrange_pages", () => {
  const entries = ["a", "b", "c", "d"].map(dir);

  it("puts entries no screen knows at the end of the last screen", () => {
    expect(names(arrange_pages(entries, [["c"], ["a"]]))).toEqual([["c"], ["a", "b", "d"]]);
    expect(names(arrange_pages(entries, []))).toEqual([["a", "b", "c", "d"]]);
  });

  it("skips gone and repeated names, and the screens that leaves empty", () => {
    expect(names(arrange_pages(entries, [["gone"], ["d", "gone", "d"], ["a", "b", "c"]]))).toEqual([["d"], ["a", "b", "c"]]);
  });

  it("has no screens without entries", () => {
    expect(arrange_pages([], [["gone"]])).toEqual([]);
  });
});

describe("pack_pages", () => {
  it("flows icons around a widget and wraps one that doesn't fit the row", () => {
    const page = [dir("a"), widget("w", 2, 2), dir("b"), dir("c"), widget("wide", 6, 1)];
    expect(cells(pack_pages([page], 4, 4))).toEqual([["a@0,0", "w@1,0", "b@3,0", "c@0,1", "wide@0,2"]]);
  });

  it("moves what doesn't fit to the front of the next screen, in order", () => {
    const pages = [["a", "b", "c", "d", "e", "f"].map(dir), [dir("g")]];
    expect(cells(pack_pages(pages, 2, 2))).toEqual([
      ["a@0,0", "b@1,0", "c@0,1", "d@1,1"],
      ["e@0,0", "f@1,0", "g@0,1"],
    ]);
  });

  it("adds screens at the end until everything is placed, cutting a widget taller than the screen", () => {
    expect(cells(pack_pages([[dir("a"), widget("tall", 2, 8), dir("b")]], 2, 2))).toEqual([["a@0,0"], ["tall@0,0"], ["b@0,0"]]);
  });
});

describe("home layout file", () => {
  it("round-trips", () => {
    const pages = [["a", "b"], ["c"]];
    expect(parse_home_layout(serialize_home_layout(pages))).toEqual({ pages, migrated: false });
  });

  it("migrates version 1 to one screen in the same order, a dock at its end", () => {
    expect(parse_home_layout(JSON.stringify({ version: 1, order: ["a", "b"] }))).toEqual({ pages: [["a", "b"]], migrated: true });
    const docked = { version: 1, order: ["a", "b"], dock: ["c", "a"] };
    expect(parse_home_layout(JSON.stringify(docked))).toEqual({ pages: [["a", "b", "c"]], migrated: true });
  });

  it("treats corrupt or unknown files as no saved screens", () => {
    expect(parse_home_layout("{")).toEqual({ pages: [], migrated: false });
    expect(parse_home_layout(JSON.stringify({ version: 3, pages: [] }))).toEqual({ pages: [], migrated: false });
  });
});
