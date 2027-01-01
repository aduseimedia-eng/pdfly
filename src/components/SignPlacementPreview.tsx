import { useEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { pdfjsAssetOptions } from "../lib/pdfjsOptions";

export type SignatureImage = { url: string; width: number; height: number };
export type SignaturePosition = { x: number; y: number; width: number; height: number; rotation: number; u: number; v: number };

type Props = { file: File; page: number; setPage: (page: number) => void; signature: SignatureImage | null; position: SignaturePosition | null; onPosition: (position: SignaturePosition | null) => void; disabled: boolean };

export default function SignPlacementPreview({ file, page, setPage, signature, position, onPosition, disabled }: Props) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState("");
  const [geometry, setGeometry] = useState<{ width: number; height: number; rotation: number; convert: (x: number, y: number) => number[] } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    let task: { promise: Promise<PDFDocumentProxy>; destroy: () => Promise<void> } | undefined;
    setPdf(null); setError(""); setGeometry(null);
    void (async () => {
      try {
        const [pdfjs, worker, bytes] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"), file.arrayBuffer()]);
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        task = pdfjs.getDocument({ data: new Uint8Array(bytes), ...pdfjsAssetOptions });
        const doc = await task.promise;
        if (!cancelled) { setPdf(doc); if (page > doc.numPages) setPage(1); }
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : "Could not open the PDF."); }
    })();
    return () => { cancelled = true; if (task) void task.destroy(); };
  // The selected page is intentionally not a dependency: changing it must not reload the file.
  }, [file]);
  useEffect(() => {
    if (!pdf || page < 1 || page > pdf.numPages) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | undefined;
    setGeometry(null); setError("");
    void (async () => {
      try {
        const pdfPage = await pdf.getPage(page);
        if (cancelled || !canvasRef.current) return;
        const viewport = pdfPage.getViewport({ scale: 1 });
        const renderViewport = pdfPage.getViewport({ scale: Math.min(2, 1600 / Math.max(viewport.width, viewport.height)) });
        const canvas = canvasRef.current;
        canvas.width = Math.ceil(renderViewport.width); canvas.height = Math.ceil(renderViewport.height);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not display this page.");
        setGeometry({ width: viewport.width, height: viewport.height, rotation: pdfPage.rotate, convert: (x, y) => viewport.convertToPdfPoint(x, y) });
        renderTask = pdfPage.render({ canvas, canvasContext: context, viewport: renderViewport });
        await renderTask.promise;
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : "Could not display this page."); }
    })();
    return () => { cancelled = true; renderTask?.cancel(); };
  }, [pdf, page]);
  const place = (u: number, v: number) => {
    if (!geometry || !signature || disabled) return;
    const ratio = signature.width / signature.height;
    const width = Math.min(160, geometry.width * .8, 60 * ratio, geometry.height * .8 * ratio);
    const height = width / ratio;
    u = Math.max(width / (2 * geometry.width), Math.min(1 - width / (2 * geometry.width), u));
    v = Math.max(height / (2 * geometry.height), Math.min(1 - height / (2 * geometry.height), v));
    const [x, y] = geometry.convert(u * geometry.width, v * geometry.height);
    onPosition({ x, y, width, height, rotation: geometry.rotation, u, v });
  };
  const pointerPosition = (event: PointerEvent<HTMLDivElement>) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (rect) place((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction || !signature || !geometry) return;
    event.preventDefault();
    const step = event.shiftKey ? .05 : .01;
    place((position?.u ?? .5) + direction[0] * step, (position?.v ?? .5) + direction[1] * step);
  };
  return <section className="sign-placement" aria-label="Signature placement">
    <div className="sign-placement-heading"><div><h3>Place your signature</h3><p>{signature ? "Click or drag on the page to position your signature. Use arrow keys for fine adjustments." : "Draw or type your signature above, then select its position on the page."}</p></div>
      <div className="sign-page-controls"><button type="button" onClick={() => { onPosition(null); setPage(page - 1); }} disabled={disabled || !pdf || page <= 1}>Previous</button><span>Page {pdf ? page : "–"} of {pdf?.numPages ?? "–"}</span><button type="button" onClick={() => { onPosition(null); setPage(page + 1); }} disabled={disabled || !pdf || page >= pdf.numPages}>Next</button></div>
    </div>
    {error && <p className="tool-message tool-error" role="alert">{error}</p>}
    {!error && !pdf && <p role="status">Loading PDF preview...</p>}
    {pdf && <div className="sign-preview-stage"><div ref={surfaceRef} className={`sign-page-surface ${signature ? "can-place" : ""}`} style={geometry ? { aspectRatio: `${geometry.width} / ${geometry.height}` } : undefined} role="application" aria-label="PDF page signature placement. Use arrow keys to move the signature." tabIndex={signature && geometry ? 0 : -1} onKeyDown={onKey} onPointerDown={(event) => { if (!signature || disabled) return; event.preventDefault(); event.currentTarget.focus({ preventScroll: true }); draggingRef.current = true; event.currentTarget.setPointerCapture(event.pointerId); pointerPosition(event); }} onPointerMove={(event) => { if (draggingRef.current) pointerPosition(event); }} onPointerUp={() => { draggingRef.current = false; }} onPointerCancel={() => { draggingRef.current = false; }}>
      <canvas ref={canvasRef} aria-label={`Page ${page} preview`} />
      {position && signature && geometry && <div className="sign-position-marker" style={{ left: `${position.u * 100}%`, top: `${position.v * 100}%`, width: `${position.width / geometry.width * 100}%`, height: `${position.height / geometry.height * 100}%` }}><img src={signature.url} alt="" draggable={false} /></div>}
    </div></div>}
    <p className="sign-placement-status" role="status">{position ? `Signature positioned on page ${page}.` : "Select a position on the page to continue."}</p>
  </section>;
}
