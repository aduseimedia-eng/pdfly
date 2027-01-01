import type { PDFDocumentProxy } from "pdfjs-dist";

type PrintOptions = {
  rotation: number;
  signal: AbortSignal;
  onProgress: (page: number, total: number) => void;
};

export type PreparedPdfPrint = { print: () => void; dispose: () => void };

/** Build a print-only view containing the PDF's rendered pages. */
export async function preparePdfPrint(pdf: PDFDocumentProxy, options: PrintOptions): Promise<PreparedPdfPrint> {
  const printRoot = document.createElement("div");
  printRoot.className = "pdfly-print-root";
  printRoot.setAttribute("aria-hidden", "true");
  const style = document.createElement("style");
  style.textContent = ".pdfly-print-root{display:none} @media print{body > :not(.pdfly-print-root){display:none!important} html,body{margin:0!important;padding:0!important;background:#fff!important} .pdfly-print-root{display:block!important;print-color-adjust:exact;-webkit-print-color-adjust:exact} .pdf-print-page{margin:0;padding:0;overflow:hidden;break-after:page;page-break-after:always} .pdf-print-page:last-child{break-after:auto;page-break-after:auto} .pdf-print-page img{display:block;width:100%;height:100%;max-width:none!important;max-height:none!important}}";
  document.head.appendChild(style);
  document.body.appendChild(printRoot);
  const urls: string[] = [];
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    printRoot.remove();
    style.remove();
    for (const url of urls) URL.revokeObjectURL(url);
  };
  const checkCancelled = () => {
    if (options.signal.aborted) throw new DOMException("Printing cancelled", "AbortError");
  };

  try {
    for (let number = 1; number <= pdf.numPages; number++) {
      checkCancelled();
      options.onProgress(number, pdf.numPages);
      const page = await pdf.getPage(number);
      checkCancelled();
      const rotation = (((page.rotate + options.rotation) % 360) + 360) % 360;
      const original = page.getViewport({ scale: 1, rotation });
      // Render normal pages at 216 dpi, while bounding unusually large pages.
      const scale = Math.min(3, 4096 / Math.max(original.width, original.height), Math.sqrt(16000000 / (original.width * original.height)));
      const viewport = page.getViewport({ scale, rotation });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error(`Could not prepare page ${number} for printing.`);
      const task = page.render({ canvas, canvasContext: context, viewport });
      const cancelRender = () => task.cancel();
      options.signal.addEventListener("abort", cancelRender, { once: true });
      try {
        await task.promise;
        checkCancelled();
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error(`Could not prepare page ${number} for printing.`)), "image/png"));
        checkCancelled();
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const wrapper = document.createElement("section");
        const pageName = `pdflyPage${number}`;
        wrapper.className = "pdf-print-page";
        wrapper.style.cssText = `page:${pageName};width:${original.width}pt;height:${original.height}pt`;
        style.textContent += ` @page ${pageName}{size:${original.width}pt ${original.height}pt;margin:0}`;
        if (number === 1) style.textContent += ` @page{size:${original.width}pt ${original.height}pt;margin:0}`;
        const image = document.createElement("img");
        image.alt = "";
        image.src = url;
        wrapper.appendChild(image);
        printRoot.appendChild(wrapper);
        await image.decode();
        checkCancelled();
      } finally {
        options.signal.removeEventListener("abort", cancelRender);
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    return {
      print: () => {
        checkCancelled();
        window.print();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
