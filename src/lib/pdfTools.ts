import type { PDFPage, TransformationMatrix } from "pdf-lib";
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

export async function convertPdfToWord(file: File): Promise<Blob> {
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
  const paragraphs: Array<InstanceType<typeof docx.Paragraph>> = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const lines = content.items
      .filter((item): item is typeof item & { str: string } => "str" in item)
      .map((item) => item.str.trim())
      .filter(Boolean);

    if (lines.length) {
      paragraphs.push(
        new docx.Paragraph({
          children: [new docx.TextRun(lines.join(" "))],
          spacing: { after: 240 },
        }),
      );
    }
  }

  if (!paragraphs.length) {
    paragraphs.push(
      new docx.Paragraph("No selectable text was found in this PDF."),
    );
  }

  const wordDocument = new docx.Document({
    sections: [{ properties: {}, children: paragraphs }],
  });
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
