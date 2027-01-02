/** Use packaged OCR resources in Chrome extensions, which cannot load remote code. */
export async function createEnglishOcrWorker() {
  const { createWorker } = await import("tesseract.js");
  if (globalThis.location?.protocol !== "chrome-extension:") return createWorker("eng");
  const base = new URL("./ocr/", globalThis.location.href);
  return createWorker("eng", 1, {
    workerPath: new URL("worker.min.js", base).href,
    corePath: new URL("core/", base).href,
    langPath: new URL("lang/", base).href,
    workerBlobURL: false,
  });
}
