import type { PDFDocumentProxy } from "pdfjs-dist";

type PrintOptions = {
  rotation: number;
  name: string;
  signal: AbortSignal;
  onProgress: (page: number, total: number) => void;
};

export type PreparedPdfPrint = { print: () => void; dispose: () => void };

/** Build a separate print document containing only the PDF's rendered pages. */
export async function preparePdfPrint(pdf: PDFDocumentProxy, options: PrintOptions): Promise<PreparedPdfPrint> {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  iframe.style.cssText = "position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none";
  document.body.appendChild(iframe);
  const urls: string[] = [];
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    iframe.remove();
    for (const url of urls) URL.revokeObjectURL(url);
  };
  const checkCancelled = () => {
    if (options.signal.aborted) throw new DOMException("Printing cancelled", "AbortError");
  };

  try {
    const printWindow = iframe.contentWindow;
    const printDocument = iframe.contentDocument;
    if (!printWindow || !printDocument) throw new Error("Could not create a print view.");
    printDocument.open();
    printDocument.write("<!doctype html><html><head><meta charset='utf-8'></head><body></body></html>");
    printDocument.close();
    printDocument.title = options.name;
    const style = printDocument.createElement("style");
    style.textContent = "html,body{margin:0;padding:0} .pdf-print-page{margin:0;padding:0;overflow:hidden;break-after:page;page-break-after:always} .pdf-print-page:last-child{break-after:auto;page-break-after:auto} .pdf-print-page img{display:block;width:100%;height:100%}";
    printDocument.head.appendChild(style);

    for (let number = 1; number <= pdf.numPages; number++) {
      checkCancelled();
      options.onProgress(number, pdf.numPages);
      const page = await pdf.getPage(number);
      checkCancelled();
      const rotation = (((page.rotate + options.rotation) % 360) + 360) % 360;
      const original = page.getViewport({ scale: 1, rotation });
      // Bound each canvas while keeping normal pages close to 144 dpi.
      const scale = Math.min(2, 4096 / Math.max(original.width, original.height), Math.sqrt(16000000 / (original.width * original.height)));
      const viewport = page.getViewport({ scale, rotation });
      const canvas = printDocument.createElement("canvas");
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
        const wrapper = printDocument.createElement("section");
        const pageName = `pdflyPage${number}`;
        wrapper.className = "pdf-print-page";
        wrapper.style.cssText = `page:${pageName};width:${original.width}pt;height:${original.height}pt`;
        style.textContent += ` @page ${pageName}{size:${original.width}pt ${original.height}pt;margin:0}`;
        if (number === 1) style.textContent += ` @page{size:${original.width}pt ${original.height}pt;margin:0}`;
        const image = printDocument.createElement("img");
        image.alt = "";
        image.src = url;
        wrapper.appendChild(image);
        printDocument.body.appendChild(wrapper);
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
        printWindow.addEventListener("afterprint", dispose, { once: true });
        printWindow.focus();
        printWindow.print();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
