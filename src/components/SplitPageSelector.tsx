import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { pdfjsAssetOptions } from "../lib/pdfjsOptions";
import { parsePageSelection } from "../lib/splitPdf";
import PdfCanvas from "./PdfCanvas";

function PageThumbnail({ pdf, page }: { pdf: PDFDocumentProxy; page: number }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "250px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return <div className="split-thumbnail" ref={setElement}>{visible && <PdfCanvas pdf={pdf} pageNumber={page} thumbnail />}</div>;
}

export default function SplitPageSelector({ file, selected, onChange, disabled }: { file: File; selected: number[]; onChange: (pages: number[]) => void; disabled: boolean }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState("");
  const [range, setRange] = useState("");
  const [rangeError, setRangeError] = useState("");
  useEffect(() => {
    let cancelled = false;
    let task: { promise: Promise<PDFDocumentProxy>; destroy: () => Promise<void> } | undefined;
    setPdf(null); setError(""); setRange(""); setRangeError("");
    const open = async () => {
      try {
        const [pdfjs, worker, bytes] = await Promise.all([
          import("pdfjs-dist/legacy/build/pdf.mjs"),
          import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
          file.arrayBuffer(),
        ]);
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        task = pdfjs.getDocument({ data: new Uint8Array(bytes), ...pdfjsAssetOptions });
        const document = await task.promise;
        if (!cancelled) setPdf(document);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "This PDF could not be opened.");
      }
    };
    void open();
    return () => { cancelled = true; if (task) void task.destroy(); };
  }, [file]);
  if (error) return <p className="tool-message" role="alert">Unable to open this PDF: {error}</p>;
  if (!pdf) return <p className="tool-message" role="status">Loading pages…</p>;
  return (
    <section className="split-selector" aria-label="Select PDF pages">
      <div className="split-selector-header">
        <div><h3>Select pages</h3><p>Choose the pages you want to keep in your new file.</p></div>
        <div className="split-selection-actions">
          <button type="button" disabled={disabled} onClick={() => onChange(Array.from({ length: pdf.numPages }, (_, i) => i + 1))}>Select all</button>
          <button type="button" disabled={disabled || !selected.length} onClick={() => onChange([])}>Clear</button>
        </div>
      </div>
      <div className="split-range">
        <label htmlFor="split-page-range">Select by page number</label>
        <div><input id="split-page-range" value={range} disabled={disabled} placeholder="e.g. 1-3, 5" onChange={(event) => { setRange(event.target.value); setRangeError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); try { onChange(parsePageSelection(range, pdf.numPages)); setRangeError(""); } catch (cause) { setRangeError(cause instanceof Error ? cause.message : "Invalid page range."); } } }} />
          <button type="button" disabled={disabled} onClick={() => { try { onChange(parsePageSelection(range, pdf.numPages)); setRangeError(""); } catch (cause) { setRangeError(cause instanceof Error ? cause.message : "Invalid page range."); } }}>Apply</button></div>
        {rangeError && <p role="alert">{rangeError}</p>}
      </div>
      <p className="split-selection-count" role="status" aria-live="polite">{selected.length} of {pdf.numPages} pages selected</p>
      <div className="split-page-grid">
        {Array.from({ length: pdf.numPages }, (_, index) => index + 1).map((page) => {
          const checked = selected.includes(page);
          return <button className={`split-page-card ${checked ? "is-selected" : ""}`} type="button" key={page} aria-label={`Select page ${page}`} aria-pressed={checked} disabled={disabled} onClick={() => onChange(checked ? selected.filter((item) => item !== page) : [...selected, page].sort((a, b) => a - b))}>
            <span className="split-check" aria-hidden="true">{checked ? "✓" : ""}</span><PageThumbnail pdf={pdf} page={page} /><span>Page {page}</span>
          </button>;
        })}
      </div>
    </section>
  );
}
