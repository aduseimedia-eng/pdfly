export async function mergePdfFiles(files: File[]): Promise<Blob> {
  if (files.length < 2)
    throw new Error("Choose at least two PDF files to merge.");

  const { PDFDocument } = await import("pdf-lib");
  const merged = await PDFDocument.create();
  for (const file of files) {
    const source = await PDFDocument.load(await file.arrayBuffer());
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }

  const bytes = await merged.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

export async function convertPdfToWord(file: File): Promise<Blob> {
  const [docx, pdfjs, worker] = await Promise.all([
    import("docx"),
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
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

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
