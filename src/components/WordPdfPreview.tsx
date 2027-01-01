import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Minus, Plus } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { pdfjsAssetOptions } from "../lib/pdfjsOptions";
import PdfCanvas from "./PdfCanvas";

export default function WordPdfPreview({ file }: { file: File }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { promise: Promise<PDFDocumentProxy>; destroy: () => Promise<void> } | undefined;
    setPdf(null);
    setPage(1);
    setZoom(100);
    setError("");
    const open = async () => {
      try {
        const [pdfjs, worker] = await Promise.all([
          import("pdfjs-dist/legacy/build/pdf.mjs"),
          import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
        ]);
        const bytes = await file.arrayBuffer();
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        loadingTask = pdfjs.getDocument({ data: new Uint8Array(bytes), ...pdfjsAssetOptions });
        const document = await loadingTask.promise;
        if (!cancelled) setPdf(document);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "This PDF could not be previewed.");
      }
    };
    void open();
    return () => { cancelled = true; if (loadingTask) void loadingTask.destroy(); };
  }, [file]);

  return (
    <section className="word-preview" aria-label="Original PDF preview">
      <div className="word-preview-heading">
        <span className="word-preview-heading-icon"><FileText size={18} aria-hidden="true" /></span>
        <div><h3>Original PDF</h3><p title={file.name}>{file.name}</p></div>
      </div>
      <div className="word-preview-toolbar">
        <div className="word-preview-pages" aria-label="Preview page controls">
          <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={!pdf || page <= 1} aria-label="Previous preview page"><ChevronLeft size={17} /></button>
          <span aria-live="polite">{pdf ? `Page ${page} of ${pdf.numPages}` : "Page preview"}</span>
          <button type="button" onClick={() => setPage((current) => Math.min(pdf?.numPages ?? 1, current + 1))} disabled={!pdf || page >= pdf.numPages} aria-label="Next preview page"><ChevronRight size={17} /></button>
        </div>
        <div className="word-preview-zoom" aria-label="Preview zoom controls">
          <button type="button" onClick={() => setZoom((current) => Math.max(70, current - 10))} disabled={!pdf || zoom <= 70} aria-label="Zoom out preview"><Minus size={15} /></button>
          <span>{zoom}%</span>
          <button type="button" onClick={() => setZoom((current) => Math.min(160, current + 10))} disabled={!pdf || zoom >= 160} aria-label="Zoom in preview"><Plus size={15} /></button>
        </div>
      </div>
      <div className="page-stage word-preview-stage">
        {pdf ? <PdfCanvas key={`${page}-${zoom}`} pdf={pdf} pageNumber={page} zoom={zoom} fitMode="page" /> : (
          <div className="word-preview-placeholder" role="status">
            {error ? <><strong>Preview unavailable</strong><span>{error}</span></> : <><span className="spinning-indicator" /><span>Opening your PDF…</span></>}
          </div>
        )}
      </div>
      <p className="word-preview-caption">Preview of your original file. Your Word document may look different.</p>
    </section>
  );
}
