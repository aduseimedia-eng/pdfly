import type { PDFPage, TransformationMatrix } from "pdf-lib";
import type { ISectionOptions } from "docx";
type TesseractWorker = import("tesseract.js").Worker;
import { strFromU8, unzipSync } from "fflate";
import { pdfjsAssetOptions } from "./pdfjsOptions";

export async function mergePdfFiles(files: File[]): Promise<Blob> {
  if (files.length < 2)
    throw new Error("Choose at least two PDF files to merge.");

  const { PDFDocument } = await import("pdf-lib");
  const merged = await PDFDocument.create();
  const sources: PDFPage[][] = [];
  let canvasWidth = 0;
  let canvasHeight = 0;

  for (const file of files) {
    const source = await PDFDocument.load(await file.arrayBuffer());
    const pages = source.getPages();
    for (const page of pages) {
      const { width, height } = page.getSize();
      const rotation = ((page.getRotation().angle % 360) + 360) % 360;
      const quarterTurn = rotation === 90 || rotation === 270;
      canvasWidth = Math.max(canvasWidth, quarterTurn ? height : width);
      canvasHeight = Math.max(canvasHeight, quarterTurn ? width : height);
    }
    sources.push(pages);
  }

  for (const pages of sources) {
    for (const sourcePage of pages) {
      const { width: sourceWidth, height: sourceHeight } = sourcePage.getSize();
      const rotation = ((sourcePage.getRotation().angle % 360) + 360) % 360;
      const quarterTurn = rotation === 90 || rotation === 270;
      const visibleWidth = quarterTurn ? sourceHeight : sourceWidth;
      const visibleHeight = quarterTurn ? sourceWidth : sourceHeight;
      const transform: TransformationMatrix | undefined =
        rotation === 90
          ? [0, -1, 1, 0, 0, sourceWidth]
          : rotation === 180
            ? [-1, 0, 0, -1, sourceWidth, sourceHeight]
            : rotation === 270
              ? [0, 1, -1, 0, sourceHeight, 0]
              : undefined;
      const outputPage = merged.addPage([canvasWidth, canvasHeight]);
      if (!sourcePage.node.normalizedEntries().Contents) continue;
      const embeddedPage = await merged.embedPage(
        sourcePage,
        undefined,
        transform,
      );
      const scale = Math.min(
        canvasWidth / visibleWidth,
        canvasHeight / visibleHeight,
      );
      const width = visibleWidth * scale;
      const height = visibleHeight * scale;
      outputPage.drawPage(embeddedPage, {
        x: (canvasWidth - width) / 2,
        y: (canvasHeight - height) / 2,
        width,
        height,
      });
    }
  }

  const bytes = await merged.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

export async function removePdfPage(
  file: File,
  pageNumber: number,
): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  const pageCount = pdf.getPageCount();
  if (pageCount <= 1) {
    throw new Error("A PDF must keep at least one page.");
  }
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pageCount) {
    throw new Error(`Choose a page between 1 and ${pageCount}.`);
  }

  pdf.removePage(pageNumber - 1);
  const bytes = await pdf.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

const toPdfBlob = (bytes: Uint8Array) =>
  new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });

export async function splitPdfIntoPages(file: File): Promise<Blob[]> {
  const { PDFDocument } = await import("pdf-lib");
  const source = await PDFDocument.load(await file.arrayBuffer());
  const outputs: Blob[] = [];
  for (let index = 0; index < source.getPageCount(); index += 1) {
    const output = await PDFDocument.create();
    const [page] = await output.copyPages(source, [index]);
    output.addPage(page);
    outputs.push(toPdfBlob(await output.save()));
  }
  return outputs;
}

export async function rotatePdf(file: File, degrees: number): Promise<Blob> {
  const { PDFDocument, degrees: pdfDegrees } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  for (const page of pdf.getPages()) {
    const angle = (page.getRotation().angle + degrees) % 360;
    page.setRotation(pdfDegrees(angle));
  }
  return toPdfBlob(await pdf.save());
}

export async function watermarkPdf(file: File, text: string): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb, degrees } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const label = text.trim();
  if (!label) throw new Error("Enter watermark text first.");
  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.max(24, Math.min(width, height) * 0.075);
    const textWidth = font.widthOfTextAtSize(label, size);
    page.drawText(label, {
      x: (width - textWidth) / 2,
      y: height / 2,
      size,
      font,
      rotate: degrees(-35),
      color: rgb(0.35, 0.3, 0.48),
      opacity: 0.22,
    });
  }
  return toPdfBlob(await pdf.save());
}

export async function numberPdfPages(file: File): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const pages = pdf.getPages();
  pages.forEach((page, index) => {
    const label = `${index + 1} / ${pages.length}`;
    const size = 10;
    const { width } = page.getSize();
    page.drawText(label, {
      x: (width - font.widthOfTextAtSize(label, size)) / 2,
      y: 20,
      size,
      font,
      color: rgb(0.35, 0.35, 0.38),
    });
  });
  return toPdfBlob(await pdf.save());
}

export async function repairPdf(file: File): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  return toPdfBlob(await pdf.save({ useObjectStreams: true }));
}

export async function convertPdfToJpg(
  file: File,
  quality = 0.9,
  scale = 1.6,
): Promise<Array<{ blob: Blob; filename: string }>> {
  return convertPdfPagesToImages(file, "image/jpeg", quality, scale);
}

export async function convertPdfToPng(
  file: File,
  scale = 2,
): Promise<Array<{ blob: Blob; filename: string }>> {
  return convertPdfPagesToImages(file, "image/png", 1, scale);
}

async function convertPdfPagesToImages(
  file: File,
  imageType: "image/png" | "image/jpeg",
  quality: number,
  scale: number,
): Promise<Array<{ blob: Blob; filename: string }>> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    ...pdfjsAssetOptions,
  }).promise;
  const baseName = file.name.replace(/\.pdf$/i, "") || "document";
  const outputs: Array<{ blob: Blob; filename: string }> = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Could not prepare a page image.");
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error(`Could not export this page as ${imageType === "image/png" ? "PNG" : "JPG"}.`)),
        imageType,
        imageType === "image/jpeg" ? quality : undefined,
      ),
    );
    outputs.push({
      blob,
      filename: `${baseName}-page-${String(pageNumber).padStart(2, "0")}.${imageType === "image/png" ? "png" : "jpg"}`,
    });
    canvas.width = 0;
    canvas.height = 0;
  }
  return outputs;
}

export async function processPdfSecurity(
  file: File,
  operation: "compress" | "protect" | "unlock",
  passwords: { userPassword?: string; ownerPassword?: string } = {},
): Promise<Blob> {
  const bytes = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./qpdf.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<{ bytes?: ArrayBuffer; error?: string }>) => {
      worker.terminate();
      if (event.data.error) {
        reject(new Error(event.data.error));
        return;
      }
      if (!event.data.bytes) {
        reject(new Error("PDF processing did not return an output file."));
        return;
      }
      resolve(new Blob([event.data.bytes], { type: "application/pdf" }));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "Could not process this PDF."));
    };
    worker.postMessage({ operation, bytes, ...passwords }, [bytes]);
  });
}

export type CompressionLevel = "clear" | "balanced" | "smallest";

export async function compressPdf(
  file: File,
  level: CompressionLevel = "clear",
  onProgress?: (current: number, total: number) => void,
): Promise<Blob> {
  let optimized: Blob;
  try {
    optimized = await processPdfSecurity(file, "compress");
  } catch {
    optimized = file;
  }
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const source = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    ...pdfjsAssetOptions,
  }).promise;
  const { PDFDocument } = await import("pdf-lib");
  const output = await PDFDocument.create();
  const settings = {
    clear: { dpi: 260, quality: 0.94 },
    balanced: { dpi: 160, quality: 0.8 },
    smallest: { dpi: 105, quality: 0.62 },
  } satisfies Record<CompressionLevel, { dpi: number; quality: number }>;
  const { dpi, quality } = settings[level];

  for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber += 1) {
    onProgress?.(pageNumber, source.numPages);
    const page = await source.getPage(pageNumber);
    const scale = dpi / 72;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Could not prepare a page for compression.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const jpeg = await new Promise<Uint8Array>((resolve, reject) =>
      canvas.toBlob(
        async (blob) => {
          if (!blob) {
            reject(new Error("Could not encode a compressed PDF page."));
            return;
          }
          resolve(new Uint8Array(await blob.arrayBuffer()));
        },
        "image/jpeg",
        quality,
      ),
    );
    const image = await output.embedJpg(jpeg);
    const outputPage = output.addPage([viewport.width / scale, viewport.height / scale]);
    outputPage.drawImage(image, {
      x: 0,
      y: 0,
      width: viewport.width / scale,
      height: viewport.height / scale,
    });
    canvas.width = 0;
    canvas.height = 0;
  }

  const rasterized = toPdfBlob(await output.save({ useObjectStreams: true }));
  if (rasterized.size < optimized.size && rasterized.size < file.size) return rasterized;
  return optimized;
}

export async function protectPdf(file: File, userPassword: string, ownerPassword: string): Promise<Blob> {
  return processPdfSecurity(file, "protect", { userPassword, ownerPassword });
}

export async function unlockPdf(file: File, password: string): Promise<Blob> {
  return processPdfSecurity(file, "unlock", { userPassword: password });
}

export async function convertWordToHtml(file: File): Promise<string> {
  const module = await import("mammoth");
  const mammoth = module.default;
  const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const parsed = new DOMParser().parseFromString(result.value, "text/html");
  parsed.querySelectorAll("script, iframe, object, embed, form").forEach((node) => node.remove());
  parsed.querySelectorAll("*").forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name);
      if (["href", "src"].includes(attribute.name.toLowerCase()) && /^\s*javascript:/i.test(attribute.value)) {
        element.removeAttribute(attribute.name);
      }
    }
  });
  return parsed.body.innerHTML;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;");

export async function convertExcelToHtml(file: File): Promise<string> {
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const readXml = (path: string) => {
    const bytes = archive[path];
    return bytes ? new DOMParser().parseFromString(strFromU8(bytes), "application/xml") : null;
  };
  const workbook = readXml("xl/workbook.xml");
  const relationships = readXml("xl/_rels/workbook.xml.rels");
  if (!workbook || !relationships) throw new Error("This workbook does not contain readable sheets.");
  const relTargets = new Map<string, string>();
  relationships.querySelectorAll("Relationship").forEach((item) => {
    relTargets.set(item.getAttribute("Id") ?? "", item.getAttribute("Target") ?? "");
  });
  const shared = readXml("xl/sharedStrings.xml");
  const strings = shared
    ? Array.from(shared.querySelectorAll("si")).map((item) =>
        Array.from(item.querySelectorAll("t")).map((part) => part.textContent ?? "").join(""),
      )
    : [];
  const sheets = Array.from(workbook.querySelectorAll("sheet"));
  const content = sheets.map((sheet) => {
    const id = sheet.getAttribute("r:id") ?? sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? "";
    const target = relTargets.get(id);
    if (!target) return "";
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
    const sheetXml = readXml(path);
    if (!sheetXml) return "";
    const rows = Array.from(sheetXml.querySelectorAll("sheetData > row")).map((row) => {
      const cells = Array.from(row.querySelectorAll("c")).map((cell) => {
        const type = cell.getAttribute("t");
        const raw = cell.querySelector("v")?.textContent ?? "";
        const value = type === "s" ? strings[Number(raw)] ?? "" : type === "inlineStr"
          ? Array.from(cell.querySelectorAll("t")).map((part) => part.textContent ?? "").join("")
          : raw;
        return `<td>${escapeHtml(value)}</td>`;
      });
      return `<tr>${cells.join("")}</tr>`;
    });
    return `<section class="sheet"><h2>${escapeHtml(sheet.getAttribute("name") ?? "Sheet")}</h2><table>${rows.join("")}</table></section>`;
  });
  return content.join("");
}

export async function convertPowerPointToHtml(file: File): Promise<string> {
  const { renderToHtmlString } = await import("@meshesha/pptxjs");
  return renderToHtmlString(await file.arrayBuffer());
}

export async function createSearchableOcrPdf(
  file: File,
  onProgress?: (current: number, total: number) => void,
): Promise<Blob> {
  const [{ createWorker }, pdfjs, workerUrl, { PDFDocument, StandardFonts }] = await Promise.all([
    import("tesseract.js"),
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    import("pdf-lib"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default;
  const source = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    ...pdfjsAssetOptions,
  }).promise;
  const worker = await createWorker("eng");
  const output = await PDFDocument.create();
  const font = await output.embedFont(StandardFonts.Helvetica);
  try {
    for (let number = 1; number <= source.numPages; number += 1) {
      onProgress?.(number, source.numPages);
      const page = await source.getPage(number);
      const scale = 1.5;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Could not prepare this page for OCR.");
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const recognition = await worker.recognize(canvas);
      const imageBytes = await new Promise<ArrayBuffer>((resolve, reject) =>
        canvas.toBlob((blob) => {
          if (!blob) reject(new Error("Could not prepare the OCR page image."));
          else void blob.arrayBuffer().then(resolve, reject);
        }, "image/jpeg", 0.9),
      );
      const image = await output.embedJpg(new Uint8Array(imageBytes));
      const outputPage = output.addPage([viewport.width / scale, viewport.height / scale]);
      outputPage.drawImage(image, {
        x: 0,
        y: 0,
        width: outputPage.getWidth(),
        height: outputPage.getHeight(),
      });
      const words = (recognition.data.blocks ?? []).flatMap((block) =>
        block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)),
      );
      for (const word of words) {
        const text = word.text.trim();
        if (!text) continue;
        const size = Math.max(4, (word.bbox.y1 - word.bbox.y0) / scale);
        outputPage.drawText(text, {
          x: word.bbox.x0 / scale,
          y: outputPage.getHeight() - word.bbox.y1 / scale,
          size,
          font,
          opacity: 0,
        });
      }
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    await worker.terminate();
  }
  return toPdfBlob(await output.save({ useObjectStreams: true }));
}

export async function convertPdfToPowerPoint(file: File): Promise<Blob> {
  const [{ default: PptxGenJS }, pages] = await Promise.all([
    import("pptxgenjs"),
    convertPdfToJpg(file, 0.92, 1.8),
  ]);
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.author = "PDFly";
  deck.subject = `Slides created from ${file.name}`;
  for (const page of pages) {
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not prepare a slide image."));
      reader.readAsDataURL(page.blob);
    });
    const bitmap = await createImageBitmap(page.blob);
    const slideWidth = 13.333;
    const slideHeight = 7.5;
    const scale = Math.min(slideWidth / bitmap.width, slideHeight / bitmap.height);
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    const slide = deck.addSlide();
    slide.background = { color: "F2F3F5" };
    slide.addImage({
      data,
      x: (slideWidth - width) / 2,
      y: (slideHeight - height) / 2,
      w: width,
      h: height,
    });
    bitmap.close();
  }
  const output = await deck.write({ outputType: "blob" });
  return output instanceof Blob
    ? output
    : new Blob([output as BlobPart], {
        type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      });
}

export async function imagesToPdf(files: File[]): Promise<Blob> {
  if (!files.length) throw new Error("Choose at least one JPG or PNG image.");
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isPng = file.type === "image/png" || file.name.toLowerCase().endsWith(".png");
    const image = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    const page = pdf.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  return toPdfBlob(await pdf.save());
}

async function getPdfPageText(file: File): Promise<string[]> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    ...pdfjsAssetOptions,
  }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    pages.push(
      content.items
        .filter((item): item is typeof item & { str: string } => "str" in item)
        .map((item) => item.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    );
  }
  return pages;
}

export async function addTextToPdf(file: File, text: string): Promise<Blob> {
  const label = text.trim();
  if (!label) throw new Error("Enter text to add to the PDF.");
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    const size = 16;
    const textWidth = font.widthOfTextAtSize(label, size);
    page.drawText(label, {
      x: Math.max(24, (width - textWidth) / 2),
      y: height / 2,
      size,
      font,
      color: rgb(0.12, 0.12, 0.14),
    });
  }
  return toPdfBlob(await pdf.save());
}

export async function convertPdfToCsv(file: File): Promise<Blob> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    ...pdfjsAssetOptions,
  }).promise;
  const pageRows: Array<{ page: number; cells: string[] }> = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const items = content.items
      .filter((item): item is typeof item & { str: string; transform: number[]; width: number } =>
        "str" in item && "transform" in item && typeof item.str === "string" && item.str.trim().length > 0,
      )
      .map((item) => ({
        text: item.str.trim(),
        x: item.transform[4],
        y: item.transform[5],
        width: item.width,
        fontSize: Math.max(6, Math.hypot(item.transform[0], item.transform[1])),
      }))
      .sort((left, right) => right.y - left.y || left.x - right.x);

    const rows: Array<{ y: number; fontSize: number; items: typeof items }> = [];
    for (const item of items) {
      let row = rows.find((candidate) =>
        Math.abs(candidate.y - item.y) <= Math.max(2.5, Math.min(candidate.fontSize, item.fontSize) * 0.45),
      );
      if (!row) {
        row = { y: item.y, fontSize: item.fontSize, items: [] };
        rows.push(row);
      }
      row.items.push(item);
    }

    for (const row of rows) {
      const ordered = row.items.sort((left, right) => left.x - right.x);
      const cells: string[] = [];
      let current = "";
      let previousEnd = 0;
      for (const item of ordered) {
        const gap = item.x - previousEnd;
        if (current && gap > Math.max(14, item.fontSize * 1.5)) {
          cells.push(current.trim());
          current = item.text;
        } else {
          current = current ? `${current} ${item.text}` : item.text;
        }
        previousEnd = item.x + item.width;
      }
      if (current.trim()) cells.push(current.trim());
      pageRows.push({ page: pageNumber, cells });
    }
  }

  const columnCount = Math.max(1, ...pageRows.map((row) => row.cells.length));
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const header = ["Page", "Row", ...Array.from({ length: columnCount }, (_, index) => `Column ${index + 1}`)];
  const rows = pageRows.map((row, index) => [
    String(row.page),
    String(index + 1),
    ...Array.from({ length: columnCount }, (_, column) => row.cells[column] ?? ""),
  ]);
  const csv = [header, ...rows].map((row) => row.map(escape).join(",")).join("\r\n");
  return new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
}

export async function comparePdfFiles(
  first: File,
  second: File,
): Promise<string> {
  const [left, right] = await Promise.all([
    getPdfPageText(first),
    getPdfPageText(second),
  ]);
  const count = Math.max(left.length, right.length);
  const changed: number[] = [];
  for (let index = 0; index < count; index += 1) {
    if ((left[index] ?? "") !== (right[index] ?? "")) changed.push(index + 1);
  }
  if (!changed.length) return `The extracted text matches across all ${count} pages.`;
  return `Compared ${left.length} and ${right.length} pages. Text differs on ${changed.length} page${changed.length === 1 ? "" : "s"}: ${changed.join(", ")}.`;
}

export async function organizePdfPages(
  pages: Array<{ file: File; pageNumber: number }>,
): Promise<Blob> {
  if (!pages.length) throw new Error("Add at least one page to continue.");

  const { PDFDocument } = await import("pdf-lib");
  const output = await PDFDocument.create();
  const sources = new Map<File, Awaited<ReturnType<typeof PDFDocument.load>>>();

  for (const item of pages) {
    let source = sources.get(item.file);
    if (!source) {
      source = await PDFDocument.load(await item.file.arrayBuffer());
      sources.set(item.file, source);
    }
    const sourcePageIndex = item.pageNumber - 1;
    if (sourcePageIndex < 0 || sourcePageIndex >= source.getPageCount()) {
      throw new Error(`Page ${item.pageNumber} does not exist in ${item.file.name}.`);
    }
    const [page] = await output.copyPages(source, [sourcePageIndex]);
    output.addPage(page);
  }

  const bytes = await output.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

export async function convertPdfToWord(
  file: File,
  onProgress?: (page: number, total: number, stage: "visual" | "text" | "ocr-model" | "ocr") => void,
  includeOriginalVisuals = true,
): Promise<Blob> {
  const [docx, pdfjs, worker] = await Promise.all([
    import("docx"),
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    ...pdfjsAssetOptions,
  }).promise;
  const visualSections: ISectionOptions[] = [];
  const editableSections: ISectionOptions[] = [];
  let ocrWorker: TesseractWorker | undefined;

  try {
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    onProgress?.(pageNumber, pdf.numPages, "text");
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1 });
    if (includeOriginalVisuals) {
      onProgress?.(pageNumber, pdf.numPages, "visual");
      const visualViewport = page.getViewport({ scale: 1.5 });
      const visualCanvas = document.createElement("canvas");
      visualCanvas.width = Math.ceil(visualViewport.width);
      visualCanvas.height = Math.ceil(visualViewport.height);
      const visualContext = visualCanvas.getContext("2d", { alpha: false });
      if (!visualContext) throw new Error(`Could not preserve page ${pageNumber}.`);
      await page.render({ canvas: visualCanvas, canvasContext: visualContext, viewport: visualViewport }).promise;
      const visualBlob = await new Promise<Blob>((resolve, reject) =>
        visualCanvas.toBlob((result) => result ? resolve(result) : reject(new Error(`Could not preserve page ${pageNumber}.`)), "image/jpeg", 0.94),
      );
      const visualBytes = new Uint8Array(await visualBlob.arrayBuffer());
      visualCanvas.width = 0;
      visualCanvas.height = 0;
      visualSections.push({
        properties: {
          page: {
            size: { width: Math.round(viewport.width * 20), height: Math.round(viewport.height * 20) },
            margin: { top: 0, right: 0, bottom: 0, left: 0, header: 0, footer: 0 },
          },
        },
        children: [new docx.Paragraph({
          children: [new docx.ImageRun({
            type: "jpg",
            data: visualBytes,
            transformation: {
              width: (viewport.width * 96) / 72,
              height: (viewport.height * 96) / 72,
            },
            altText: { title: `Original PDF page ${pageNumber}`, description: "Visual copy preserving the original page layout, images, and tables." },
          })],
          spacing: { before: 0, after: 0 },
        })],
      });
    }
    const [va, vb, vc, vd, ve, vf] = viewport.transform;
    const textItems = content.items
      .filter((item): item is typeof item & {
        str: string;
        transform: number[];
        width: number;
        height: number;
        fontName: string;
      } => "str" in item && "transform" in item && typeof item.str === "string" && Boolean(item.str.trim()))
      .map((item) => {
        const a = item.transform[0];
        const b = item.transform[1];
        const tx = item.transform[4];
        const ty = item.transform[5];
        return {
          text: item.str,
          x: va * tx + vc * ty + ve,
          y: vb * tx + vd * ty + vf,
          width: Math.max(0, item.width),
          size: Math.max(5, Math.min(48, Math.hypot(va * a + vc * b, vb * a + vd * b))),
          fontName: item.fontName,
        };
      })
      .sort((left, right) => left.y - right.y || left.x - right.x);

    let lines: Array<{
      y: number;
      size: number;
      items: Array<{
        text: string;
        x: number;
        y: number;
        width: number;
        size: number;
        fontName: string;
      }>;
    }> = [];
    for (const item of textItems) {
      let line = lines.find((candidate) =>
        Math.abs(candidate.y - item.y) <= Math.max(2, Math.min(candidate.size, item.size) * 0.42),
      );
      if (!line) {
        line = { y: item.y, size: item.size, items: [] };
        lines.push(line);
      }
      line.items.push(item);
    }
    lines.sort((left, right) => left.y - right.y);

    let fallbackImageData: Uint8Array | undefined;
    if (!lines.length) {
      const renderScale = 2;
      const imageViewport = page.getViewport({ scale: renderScale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(imageViewport.width);
      canvas.height = Math.ceil(imageViewport.height);
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error(`Could not render scanned page ${pageNumber}.`);
      await page.render({ canvas, canvasContext: context, viewport: imageViewport }).promise;
      if (!ocrWorker) {
        onProgress?.(pageNumber, pdf.numPages, "ocr-model");
        const tesseract = await import("tesseract.js");
        ocrWorker = await tesseract.createWorker("eng");
      }
      onProgress?.(pageNumber, pdf.numPages, "ocr");
      const recognition = await ocrWorker.recognize(canvas);
      const recognized = (recognition.data.blocks ?? []).flatMap((block) =>
        block.paragraphs.flatMap((paragraph) => paragraph.lines),
      );
      lines = recognized.map((recognizedLine) => {
        const items = recognizedLine.words
          .filter((word) => word.text.trim())
          .map((word) => ({
            text: word.text,
            x: word.bbox.x0 / renderScale,
            y: word.bbox.y0 / renderScale,
            width: (word.bbox.x1 - word.bbox.x0) / renderScale,
            size: Math.max(5, (word.bbox.y1 - word.bbox.y0) / renderScale),
            fontName: "Arial",
          }));
        return {
          y: recognizedLine.bbox.y0 / renderScale,
          size: Math.max(5, (recognizedLine.bbox.y1 - recognizedLine.bbox.y0) / renderScale),
          items,
        };
      }).filter((line) => line.items.length > 0);
      lines.sort((left, right) => left.y - right.y);
      if (!lines.length) {
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((result) => result ? resolve(result) : reject(new Error(`Could not prepare scanned page ${pageNumber}.`)), "image/jpeg", 0.92),
        );
        fallbackImageData = new Uint8Array(await blob.arrayBuffer());
      }
      canvas.width = 0;
      canvas.height = 0;
    }

    const paragraphs: InstanceType<typeof docx.Paragraph>[] = [];
    if (includeOriginalVisuals) {
      paragraphs.push(new docx.Paragraph({
        children: [new docx.TextRun({
          text: `Editable text from page ${pageNumber}`,
          bold: true,
          size: 20,
          font: "Arial",
        })],
        spacing: { after: 180 },
      }));
    }
    if (lines.length) {
      lines.forEach((line, index) => {
        line.items.sort((left, right) => left.x - right.x);
        const first = line.items[0];
        const children: Array<InstanceType<typeof docx.TextRun>> = [];
        let previousEnd = first.x;
        for (const [itemIndex, item] of line.items.entries()) {
          const gap = item.x - previousEnd;
          if (itemIndex > 0 && gap > Math.max(12, item.size * 1.35)) {
            const spaces = Math.max(2, Math.round(gap / (item.size * 0.32)));
            children.push(new docx.TextRun(" ".repeat(Math.min(spaces, 40))));
          } else if (itemIndex > 0 && gap > 1.5) {
            children.push(new docx.TextRun(" "));
          }
          const fontInfo = content.styles[item.fontName];
          const fontName = fontInfo?.fontFamily?.toLowerCase() ?? "";
          children.push(new docx.TextRun({
            text: item.text.trim(),
            font: "Arial",
            size: Math.round(item.size * 2),
            bold: /bold|black|heavy|semibold/.test(fontName),
            italics: /italic|oblique/.test(fontName),
          }));
          previousEnd = item.x + item.width;
        }
        const nextLine = lines[index + 1];
        const verticalGap = nextLine ? Math.max(0, nextLine.y - line.y - line.size * 1.2) : 0;
        paragraphs.push(new docx.Paragraph({
          children,
          indent: { left: Math.max(0, Math.round(first.x * 20)) },
          spacing: {
            before: index === 0 ? Math.max(0, Math.round((line.y - line.size) * 20)) : 0,
            after: Math.round(verticalGap * 20),
          },
        }));
      });
    } else if (fallbackImageData && !includeOriginalVisuals) {
      paragraphs.push(new docx.Paragraph({
        children: [new docx.ImageRun({
          type: "jpg",
          data: fallbackImageData,
          transformation: {
            width: (viewport.width * 96) / 72,
            height: (viewport.height * 96) / 72,
          },
        })],
        spacing: { before: 0, after: 0 },
      }));
    } else if (!lines.length) {
      paragraphs.push(new docx.Paragraph("No editable text was recognized on this page."));
    }

    editableSections.push({
      properties: {
        page: {
          size: { width: Math.round(viewport.width * 20), height: Math.round(viewport.height * 20) },
          margin: { top: 0, right: 0, bottom: 0, left: 0, header: 0, footer: 0 },
        },
      },
      children: paragraphs,
    });
  }
  } finally {
    await ocrWorker?.terminate();
  }

  const wordDocument = new docx.Document({ sections: [...visualSections, ...editableSections] });
  return docx.Packer.toBlob(wordDocument);
}

export async function signPdf(
  file: File,
  pageNumber: number,
  placement: "left" | "center" | "right",
  typedSignature: string,
  drawnSignature?: Uint8Array,
): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  const page = pdf.getPages()[pageNumber - 1];
  if (!page) {
    throw new Error(`Page ${pageNumber} does not exist in this PDF.`);
  }

  const { width } = page.getSize();
  const bottomMargin = 48;
  if (drawnSignature?.length) {
    const image = await pdf.embedPng(drawnSignature);
    const scale = Math.min(1, 190 / image.width, 56 / image.height);
    const imageWidth = image.width * scale;
    const imageHeight = image.height * scale;
    const x =
      placement === "left"
        ? 48
        : placement === "center"
          ? (width - imageWidth) / 2
          : width - imageWidth - 48;
    page.drawImage(image, {
      x,
      y: bottomMargin,
      width: imageWidth,
      height: imageHeight,
    });
  } else {
    const signature = typedSignature.trim();
    if (!signature) throw new Error("Add or draw a signature first.");
    const font = await pdf.embedFont(StandardFonts.TimesRomanItalic);
    const fontSize = 26;
    const signatureWidth = font.widthOfTextAtSize(signature, fontSize);
    const x =
      placement === "left"
        ? 48
        : placement === "center"
          ? (width - signatureWidth) / 2
          : width - signatureWidth - 48;
    page.drawText(signature, {
      x,
      y: bottomMargin,
      size: fontSize,
      font,
      color: rgb(0.12, 0.15, 0.24),
    });
  }

  const bytes = await pdf.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
