/** Open the original bytes in the browser's own PDF viewer for printing. */
export function openOriginalPdfForPrinting(file: Blob): void {
  if ("pdfViewerEnabled" in navigator && !navigator.pdfViewerEnabled) {
    throw new Error("Enable your browser's PDF viewer, or download the original PDF and print it from a PDF reader.");
  }

  const url = URL.createObjectURL(file);
  try {
    const viewer = window.open(url, "_blank");
    if (!viewer) throw new Error("Your browser blocked the PDF tab. Allow pop-ups for PDFly and try again.");
    try { viewer.opener = null; } catch { /* The browser may already have isolated the PDF viewer. */ }
    const watch = window.setInterval(() => {
      if (viewer.closed) {
        window.clearInterval(watch);
        URL.revokeObjectURL(url);
      }
    }, 2000);
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
