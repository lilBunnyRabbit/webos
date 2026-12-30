import { beforeEach, expect, test } from "vitest";
import { clear_opfs } from "$lib/core/api/services/files/opfs";
import { FilesService } from "$lib/core/api/services/files/service.svelte";
import { drop_other_pictures, is_kept_picture, keep_picture } from "./picture-store";

beforeEach(clear_opfs);

test("the next puzzle's picture replaces the copy, and both keep their name", async () => {
  const files = new FilesService();
  const first = await keep_picture(files, new Blob(["one"]), "beach.png");
  const second = await keep_picture(files, new Blob(["two"]), "beach.png");
  expect(is_kept_picture(second)).toBe(true);
  expect(second.endsWith("/beach.png")).toBe(true);

  await drop_other_pictures(files, second);
  expect(await files.get_file(first)).toBeNull();
  expect(await (await files.get_file(second))?.text()).toBe("two");

  await drop_other_pictures(files, "/home/Pictures/cat.png");
  expect(await files.get_file(second)).toBeNull();
});
