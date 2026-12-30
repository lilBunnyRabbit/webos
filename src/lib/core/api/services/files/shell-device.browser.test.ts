import { afterEach, beforeEach, expect, test, vi } from "vitest";
import kernel from "$lib/core/api";
import type { Command, CommandContext, Value } from "../shell/type";
import { clear_opfs } from "./opfs";
import { FilesService } from "./service.svelte";
import { files_shell } from "./shell";

let files: FilesService;

beforeEach(async () => {
  await clear_opfs();
  files = new FilesService();
  kernel.services.set("files", files);
  await files.init();
});

afterEach(() => {
  kernel.services.delete("files");
  vi.restoreAllMocks();
});

async function run(id: string, args: object): Promise<Value[]> {
  const command = files_shell(files).commands!.find((item) => item.id === id) as Command;
  const context = { args, piped: false, session: { cwd: "/home/Documents" }, signal: new AbortController().signal, elevated: false };
  const output = (await command.run(context as unknown as CommandContext<never>)) as AsyncIterable<Value> | undefined;
  const values: Value[] = [];
  if (output) for await (const value of output) values.push(value);
  return values;
}

test("upload copies the chosen files into the folder and yields them", async () => {
  vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["hi"], "note.txt"));
    this.files = transfer.files;
    this.dispatchEvent(new Event("change"));
  });
  expect(await run("upload", { folder: "." })).toMatchObject([{ $type: "file", path: "/home/Documents/note.txt", size: 2 }]);
  expect(await (await files.get_file("/home/Documents/note.txt"))!.text()).toBe("hi");
  await expect(run("upload", { folder: "/etc" })).rejects.toThrow("read-only");
});

test("download sends a file as it is and a folder as a zip", async () => {
  await files.create_file(await files.get_directory("/home/Documents"), "note.txt", { content: "hi" });
  const sent: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    sent.push(this.download);
  });
  await run("download", { paths: ["note.txt"] });
  await run("download", { paths: ["/home/Documents"] });
  await run("download", { paths: ["note.txt", "/home/Desktop"] });
  expect(sent).toEqual(["note.txt", "Documents.zip", "Archive.zip"]);
  await expect(run("download", { paths: ["gone.txt"] })).rejects.toThrow("no such file");
  await expect(run("download", { paths: ["/"] })).rejects.toThrow("whole disk");
});
