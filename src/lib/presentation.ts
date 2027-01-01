import { pdfjsAssetOptions } from "./pdfjsOptions";
import { estimateTextColor, hasUnmappedTextPixels } from "./presentationLayout";

export type PowerPointResult = { blob: Blob; editablePages: number; imageOnlyPages: number; ocrPages: number };
export type PowerPointStage = "page" | "ocr-model" | "ocr";

async function imageData(canvas: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not create a slide background.")), "image/png"));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not prepare a slide background."));
    reader.readAsDataURL(blob);
  });
}

export async function convertPdfToPowerPoint(file: File, onProgress?: (current: number, total: number, stage: PowerPointStage) => void, ocrImagePages = false): Promise<PowerPointResult> {
  const [{ default: PptxGenJS }, pdfjs, worker] = await Promise.all([
    import("pptxgenjs"), import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), ...pdfjsAssetOptions });
  let ocrWorker: import("tesseract.js").Worker | undefined;
  try {
    const pdf = await loadingTask.promise;
    if (!pdf.numPages) throw new Error("The PDF has no pages to export.");
    const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
    const longest = Math.max(first.width, first.height);
    const slideWidth = first.width / longest * 10;
    const slideHeight = first.height / longest * 10;
    const deck = new PptxGenJS();
    deck.defineLayout({ name: "PDFLY_PAGE", width: slideWidth, height: slideHeight });
    deck.layout = "PDFLY_PAGE";
    deck.author = "PDFly";
    deck.subject = `Slides created from ${file.name}`;
    let editablePages = 0;
    let imageOnlyPages = 0;
    let ocrPages = 0;
    const textOperators = new Set([pdfjs.OPS.showText, pdfjs.OPS.showSpacedText, pdfjs.OPS.nextLineShowText, pdfjs.OPS.nextLineSetSpacingShowText]);

    for (let number = 1; number <= pdf.numPages; number++) {
      onProgress?.(number, pdf.numPages, "page");
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items.filter((item) => "str" in item && item.str.trim());
      // Vertical or heavily skewed text cannot be positioned faithfully as a
      // PowerPoint text box, so retain those pages as complete visual copies.
      const potentiallyEditable = items.length > 0 && items.every((item) => {
        if (!("str" in item) || item.dir !== "ltr" || !item.width) return false;
        const m = pdfjs.Util.transform(viewport.transform, item.transform);
        const angle = Math.atan2(m[1], m[0]);
        return Math.abs(angle) < 0.02 && Math.abs(m[2]) < Math.hypot(m[2], m[3]) * 0.05;
      });
      const scale = Math.min(1.8, 3000 / Math.max(viewport.width, viewport.height), Math.sqrt(8000000 / (viewport.width * viewport.height)));
      const renderViewport = page.getViewport({ scale });
      const createCanvas = () => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(renderViewport.width); canvas.height = Math.ceil(renderViewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error(`Could not render page ${number}.`);
        return { canvas, context };
      };
      const background = createCanvas();
      const source = potentiallyEditable ? createCanvas() : null;
      try {
        if (source) await page.render({ canvas: source.canvas, canvasContext: source.context, viewport: renderViewport }).promise;
        await page.render({
          canvas: background.canvas, canvasContext: background.context, viewport: renderViewport,
          operationsFilter: potentiallyEditable ? (index, operators) => !textOperators.has(operators.fnArray[index]) : undefined,
        }).promise;
        const originalPixels = source?.context.getImageData(0, 0, source.canvas.width, source.canvas.height);
        const backgroundPixels = source ? background.context.getImageData(0, 0, background.canvas.width, background.canvas.height) : null;
        const positioned = source && originalPixels && backgroundPixels ? items.flatMap((item) => {
          if (!("str" in item)) return [];
          const matrix = pdfjs.Util.transform(viewport.transform, item.transform);
          const fontHeight = Math.hypot(matrix[2], matrix[3]);
          const style = content.styles[item.fontName];
          const ascent = Number.isFinite(style?.ascent) ? style.ascent : 0.8;
          const top = matrix[5] - fontHeight * ascent;
          const textWidth = item.width * viewport.scale * viewport.userUnit;
          const color = estimateTextColor(originalPixels, backgroundPixels, { x: matrix[4] * scale, y: (top - fontHeight * 0.15) * scale, width: Math.max(textWidth, fontHeight * 0.5) * scale, height: fontHeight * 1.35 * scale });
          let font: { bold?: boolean; italic?: boolean; loadedName?: string; fallbackName?: string } | undefined;
          try { font = page.commonObjs.get(item.fontName) as typeof font; } catch { /* Some PDFs have no accessible font metadata. */ }
          return [{ item, matrix, fontHeight, top, textWidth, color, family: style?.fontFamily ?? "sans-serif", font }];
        }) : [];
        // If text is invisible (such as an OCR layer over a scan), suppressing
        // it changes no pixels. Preserve the page instead of drawing duplicates.
        const textBounds = positioned.map(({ matrix, top, fontHeight, textWidth }) => ({
          x: (matrix[4] - fontHeight * 0.3) * scale,
          y: (top - fontHeight * 0.4) * scale,
          width: (textWidth * 1.2 + fontHeight * 0.6) * scale,
          height: fontHeight * 1.8 * scale,
        }));
        const editable = potentiallyEditable && positioned.length === items.length && positioned.every((item) => item.fontHeight > 0 && item.color !== null) && !!originalPixels && !!backgroundPixels && !hasUnmappedTextPixels(originalPixels, backgroundPixels, textBounds);
        const fit = Math.min(slideWidth / viewport.width, slideHeight / viewport.height);
        const width = viewport.width * fit, height = viewport.height * fit;
        const offsetX = (slideWidth - width) / 2, offsetY = (slideHeight - height) / 2;
        const slide = deck.addSlide();
        slide.background = { color: "FFFFFF" };
        let words: Array<{ text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }> = [];
        if (!editable && ocrImagePages) {
          if (!ocrWorker) {
            onProgress?.(number, pdf.numPages, "ocr-model");
            const tesseract = await import("tesseract.js");
            ocrWorker = await tesseract.createWorker("eng");
          }
          onProgress?.(number, pdf.numPages, "ocr");
          const recognition = await ocrWorker.recognize(source?.canvas ?? background.canvas, {}, { blocks: true });
          words = (recognition.data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words))).filter((word) => word.text.trim());
        }
        if (editable) {
          editablePages++;
          slide.addImage({ data: await imageData(background.canvas), x: offsetX, y: offsetY, w: width, h: height });
        } else if (words.length) {
          editablePages++;
          ocrPages++;
          for (const word of words) {
            const wordWidth = (word.bbox.x1 - word.bbox.x0) / scale;
            const wordHeight = (word.bbox.y1 - word.bbox.y0) / scale;
            slide.addText(word.text, {
              x: offsetX + word.bbox.x0 / scale * fit,
              y: offsetY + word.bbox.y0 / scale * fit,
              w: Math.max(wordWidth * 1.2, 1) * fit,
              h: Math.max(wordHeight * 1.3, 1) * fit,
              fontFace: "Arial", fontSize: Math.max(1, wordHeight * fit * 72 * 0.85),
              color: "000000", margin: 0, valign: "middle", fit: "shrink",
            });
          }
        } else {
          imageOnlyPages++;
          slide.addImage({ data: await imageData(source ? source.canvas : background.canvas), x: offsetX, y: offsetY, w: width, h: height });
        }
        if (editable) for (const { item, matrix, fontHeight, top, textWidth, color, family, font } of positioned) {
          const fontName = `${font?.loadedName ?? ""} ${font?.fallbackName ?? ""} ${family}`;
          const serif = /times/i.test(fontName) || (/serif/i.test(fontName) && !/sans/i.test(fontName));
          const face = /courier|monospace/i.test(fontName) ? "Courier New" : serif ? "Times New Roman" : "Arial";
          slide.addText(item.str, {
            x: offsetX + matrix[4] * fit,
            y: offsetY + (top - fontHeight * 0.1) * fit,
            w: Math.max(textWidth * 1.12, fontHeight * 0.55) * fit,
            h: fontHeight * 1.3 * fit,
            fontFace: face, fontSize: fontHeight * fit * 72,
            bold: !!font?.bold || /bold|black|heavy|semibold/i.test(fontName),
            italic: !!font?.italic || /italic|oblique/i.test(fontName),
            color: color!, margin: 0, breakLine: false, valign: "middle", fit: "shrink",
          });
        }
      } finally {
        background.canvas.width = 0; background.canvas.height = 0;
        if (source) { source.canvas.width = 0; source.canvas.height = 0; }
      }
    }
    const result = await deck.write({ outputType: "blob" });
    const blob = result instanceof Blob ? result : new Blob([result as BlobPart], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
    return { blob, editablePages, imageOnlyPages, ocrPages };
  } finally {
    try { await ocrWorker?.terminate(); } finally { await loadingTask.destroy(); }
  }
}
