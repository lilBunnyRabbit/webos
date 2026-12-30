import { download_report, run_job, type JobUnit } from "$lib/apps/user/pdf-tools/job";
import { PdfWriter } from "$lib/apps/user/pdf-tools/pdf";
import { pdf_file, write_at } from "$lib/apps/user/pdf-tools/pdf-files";
import kernel, { type AppsService } from "$lib/core/api";
import { base_name } from "$lib/core/api/services/files/path";
import { format_bytes } from "$lib/core/utils";
import type { DownloadFile } from "$lib/core/utils/download";
import { APP_ID } from "./ids";
import { page_points } from "./layout";
import type { ScanPage } from "./page.svelte";

/**
 * `pages` is read on each run, so Retry takes the pages as they are then. `target` null writes nothing: the PDF, called
 * `name`, is only made. Resolves `null` when it failed or was cancelled.
 */
export async function export_pdf(pages: () => ScanPage[], name: string, target: string | null): Promise<DownloadFile | null> {
  const count = pages().length;
  const files: DownloadFile[] = [];
  const done = await run_job(
    APP_ID,
    count === 1 ? "Making the PDF" : `Making a PDF of ${count} pages`,
    () => {
      const writer = new PdfWriter();
      const units: JobUnit[] = pages().map((page, index) => ({
        name: `Page ${index + 1}`,
        async run() {
          await page.prepare();
          const blob = await page.render();
          if (page.disposed) return "Removed";
          if (!blob) throw new Error(page.error ?? `Page ${index + 1} couldn't be straightened`);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const bitmap = await createImageBitmap(blob);
          const size = page_points(bitmap.width, bitmap.height);
          bitmap.close();
          await writer.append_page(size.width, size.height, async (pdf_page, document) => {
            const image = blob.type === "image/png" ? await document.embedPng(bytes) : await document.embedJpg(bytes);
            pdf_page.drawImage(image, { x: 0, y: 0, ...size });
          });
          return `${format_bytes(bytes.byteLength)}, ${blob.type === "image/png" ? "PNG" : "JPEG"}`;
        },
      }));
      units.push({
        name: "Write PDF",
        async run() {
          const bytes = await writer.finish();
          files[0] = pdf_file(name, bytes);
          if (target !== null) await write_at(target, bytes);
          return format_bytes(bytes.byteLength);
        },
      });
      return units;
    },
    () =>
      target === null
        ? download_report(APP_ID, "Scan ready", files)
        : {
            title: "Scan saved",
            message: base_name(target),
            actions: [{ label: "Open", on_click: () => void kernel.service<AppsService>("apps").open(target) }],
          }
  );
  return done ? files[0] : null;
}
