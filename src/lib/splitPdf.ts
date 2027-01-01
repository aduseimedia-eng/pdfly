import { zipSync } from "fflate";

export type SplitOutput = {
  preview: Blob;
  download: Blob;
  previewFilename: string;
  downloadFilename: string;
};

/** Read comma-separated page numbers and inclusive ranges, using 1-based pages. */
export function parsePageSelection(value: string, total: number): number[] {
  if (!value.trim()) throw new Error("Enter a page number or range.");
  const selected = new Set<number>();
  for (const part of value.split(",")) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!match) throw new Error("Use page numbers and ranges like 1-3, 5.");
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end > total || end < start) {
      throw new Error(`Choose pages between 1 and ${total}, with ranges in ascending order.`);
    }
    for (let page = start; page <= end; page++) selected.add(page);
  }
  return [...selected].sort((a, b) => a - b);
}

/** Copy selected pages without changing their original size or orientation. */
export async function splitSelectedPages(file: File, pages: number[], separate: boolean, onProgress?: (current: number, total: number) => void): Promise<SplitOutput> {
  const { PDFDocument } = await import("pdf-lib");
  const source = await PDFDocument.load(await file.arrayBuffer());
  const selected = [...new Set(pages)].sort((a, b) => a - b);
  if (!selected.length) throw new Error("Select at least one page to split.");
  if (selected.some((page) => !Number.isInteger(page) || page < 1 || page > source.getPageCount())) {
    throw new Error("One or more selected pages are no longer available. Please select pages again.");
  }
  const output = await PDFDocument.create();
  const copied = await output.copyPages(source, selected.map((page) => page - 1));
  copied.forEach((page) => output.addPage(page));
  const bytes = await output.save();
  const preview = new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/pdf" });
  const base = (file.name.replace(/\.pdf$/i, "") || "document").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 120);
  const previewFilename = `${base}-selected.pdf`;
  if (!separate) return { preview, download: preview, previewFilename, downloadFilename: previewFilename };

  const entries: Record<string, Uint8Array> = {};
  const digits = Math.max(2, String(source.getPageCount()).length);
  for (const [index, number] of selected.entries()) {
    onProgress?.(index + 1, selected.length);
    const single = await PDFDocument.create();
    const [page] = await single.copyPages(source, [number - 1]);
    single.addPage(page);
    entries[`${base}-page-${String(number).padStart(digits, "0")}.pdf`] = await single.save();
  }
  const archive = zipSync(entries, { level: 0 });
  return {
    preview,
    download: new Blob([archive.slice().buffer as ArrayBuffer], { type: "application/zip" }),
    previewFilename,
    downloadFilename: `${base}-selected-pages.zip`,
  };
}
