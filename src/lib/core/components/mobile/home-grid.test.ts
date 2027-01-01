import { expect, test } from "vitest";
import type { DesktopItem } from "$lib/core/api";
import { drop_index, measure_grid, move_entry } from "./home-grid";

const dir = (name: string): DesktopItem => ({ kind: "directory", name });
const widget = (name: string, w: number, h: number): DesktopItem => ({ kind: "widget", name, label: name, app_id: name, size: { w, h }, style: "card" });
const grid = { columns: 4, rows: 4, left: 0, cell: { width: 100, height: 100 } };

test("a phone gets four columns, a tablet more", () => {
  expect(measure_grid({ width: 320, height: 420 })).toMatchObject({ columns: 4, rows: 4 });
  expect(measure_grid({ width: 390, height: 680 })).toMatchObject({ columns: 4, rows: 6 });
  expect(measure_grid({ width: 820, height: 1000 }).columns).toBeGreaterThan(4);
});

test("drop_index takes the place nearest the finger, the end past the last icon", () => {
  const others = ["a", "b", "c"].map(dir);
  expect(drop_index(others, dir("x"), { x: 50, y: 50 }, grid)).toBe(0);
  expect(drop_index(others, dir("x"), { x: 160, y: 60 }, grid)).toBe(1);
  expect(drop_index(others, dir("x"), { x: 380, y: 390 }, grid)).toBe(3);
});

test("a wide widget dropped on the second row keeps the icons of the first before it", () => {
  const others = ["a", "b", "c"].map(dir);
  expect(drop_index(others, widget("w", 4, 2), { x: 200, y: 200 }, grid)).toBe(3);
  expect(drop_index(others, widget("w", 4, 2), { x: 200, y: 60 }, grid)).toBe(0);
});

test("move_entry steps within a screen and crosses to the front of the next", () => {
  const pages = [["a", "b"], ["c"]];
  expect(move_entry(pages, "b", "left")).toEqual([["b", "a"], ["c"]]);
  expect(move_entry(pages, "b", "right")).toBeNull();
  expect(move_entry(pages, "a", "next")).toEqual([["b"], ["a", "c"]]);
  expect(move_entry(pages, "c", "next")).toBeNull();
  expect(move_entry([["a", "b"]], "b", "next")).toEqual([["a"], ["b"]]);
});
