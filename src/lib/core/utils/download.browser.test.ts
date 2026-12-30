import { afterEach, expect, test, vi } from "vitest";
import { download_files } from "./download";
import { read_zip } from "./zip/read";

afterEach(() => vi.restoreAllMocks());

function catch_downloads() {
  const sent: { name: string; blob: Blob }[] = [];
  const blobs = new Map<string, Blob>();
  const create = URL.createObjectURL;
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    const url = create(blob);
    blobs.set(url, blob as Blob);
    return url;
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    sent.push({ name: this.download, blob: blobs.get(this.href)! });
  });
  return sent;
}

test("one result downloads as it is, several as one zip that keeps files of the same name", async () => {
  const sent = catch_downloads();
  expect(await download_files([], "all.zip")).toBe(false);
  await download_files([{ name: "a.txt", blob: new Blob(["one"]) }], "all.zip");
  await download_files(["one", "two"].map((text) => ({ name: "a.txt", blob: new Blob([text]) })), "all.zip");
  expect(sent.map((item) => item.name)).toEqual(["a.txt", "all.zip"]);
  expect(await sent[0].blob.text()).toBe("one");
  expect((await read_zip(sent[1].blob)).entries.map((entry) => entry.name)).toEqual(["a.txt", "a (1).txt"]);
});

test("a file saved over since it was opened fails instead of downloading nothing", async () => {
  const sent = catch_downloads();
  const root = await navigator.storage.getDirectory();
  const handle = await root.getFileHandle("stale.txt", { create: true });
  const write = async (text: string) => {
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
  };
  await write("one");
  const opened = await handle.getFile();
  await write("longer than one");
  await expect(download_files([{ name: "stale.txt", blob: opened }], "all.zip")).rejects.toThrow("Open it again");
  expect(sent).toEqual([]);
});
