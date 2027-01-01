import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import kernel, { UiOverlay, type AppsService, type DesktopItem, type MobileDesktopService, type UiService } from "$lib/core/api";
import { stub_service } from "$lib/core/api/kernel/test-kernel";
import MobileHome from "./mobile-home.svelte";

const WIDTH = 400;
const pages: DesktopItem[][] = [["a", "b"], ["c", "d"]].map((names) => names.map((name) => ({ kind: "directory", name })));
const save_pages = vi.fn<MobileDesktopService["save_pages"]>();
const ui = { overlay: null as UiOverlay | null };

let host: ReturnType<typeof mount>;
let target: HTMLElement;

beforeEach(async () => {
  ui.overlay = UiOverlay.HOME_EDIT;
  kernel.services.set("desktop", stub_service<MobileDesktopService>("desktop", { pages: () => pages, items: () => pages.flat(), save_pages }));
  kernel.services.set("apps", stub_service<AppsService>("apps", { get: () => undefined }));
  kernel.services.set("ui", stub_service<UiService>("ui", ui));
  target = document.createElement("div");
  // No stylesheet in tests: only what the screens are measured and scrolled by.
  const style = document.createElement("style");
  style.textContent = `[role=region] { position: relative; display: flex; overflow: hidden; height: 600px } [data-home-page] { flex: none; width: 100% }
    [role=region] > ul { position: absolute; inset: 0; margin: 0; padding: 0 } [data-home-name] { position: absolute; top: 0; left: 0 }`;
  target.append(style);
  target.style.cssText = `position: fixed; inset: 0 auto auto 0; width: ${WIDTH}px; height: 700px`;
  document.body.append(target);
  host = mount(MobileHome, { target });
  await vi.waitFor(() => expect(target.querySelector("[data-home-name=b]")).not.toBeNull());
});

afterEach(async () => {
  await unmount(host);
  target.remove();
  for (const name of ["desktop", "apps", "ui"]) kernel.services.delete(name);
});

test("holding an item at the side turns the screen, and dropping it there saves it on that screen", async () => {
  const region = target.querySelector<HTMLElement>("[role=region]")!;
  const item = target.querySelector<HTMLElement>("[data-home-name=b]")!;
  const box = item.getBoundingClientRect();
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const touch = (type: string, x: number, y: number) => {
    const point = new Touch({ identifier: 1, target: item, clientX: x, clientY: y });
    item.dispatchEvent(new TouchEvent(type, { touches: type === "touchend" ? [] : [point], changedTouches: [point], bubbles: true, cancelable: true }));
    flushSync();
  };

  touch("touchstart", start.x, start.y);
  await new Promise((resolve) => setTimeout(resolve, 250));
  touch("touchmove", WIDTH - 5, start.y);
  await vi.waitFor(() => expect(region.scrollLeft).toBe(WIDTH), { timeout: 3000 });

  touch("touchmove", 50, start.y);
  touch("touchend", 50, start.y);
  expect(save_pages).toHaveBeenCalledExactlyOnceWith([["a"], ["b", "c", "d"], []]);
});
