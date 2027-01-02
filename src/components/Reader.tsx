import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  Files,
  Minus,
  PanelLeft,
  Printer,
  RotateCw,
  Search,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { PdfDocument } from "../types";
import { pdfjsAssetOptions } from "../lib/pdfjsOptions";
import { findTextMatches, pageText, type TextMatch } from "../lib/textSearch";
import { preparePdfPrint, type PreparedPdfPrint } from "../lib/pdfPrint";
import { openOriginalPdfForPrinting } from "../lib/nativePdfPrint";
import PdfCanvas from "./PdfCanvas";
import PdfTools, { type PdfTool } from "./PdfTools";
import TopToolsMenu from "./TopToolsMenu";

function createPreviewPdf() {
  const stream = "BT /F1 18 Tf 52 760 Td (PDFly local preview) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${offset.toString().padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return pdf;
}

export default function Reader({
  document: fileDoc,
  onBack,
  onTools,
  onDocumentUpdate,
  onPageChange,
}: {
  document: PdfDocument;
  onBack: () => void;
  onTools: () => void;
  onDocumentUpdate: (changes: Partial<PdfDocument>) => void;
  onPageChange: (page: number) => void;
}) {
  const [page, setPage] = useState(fileDoc.lastPage ?? 1);
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [showThumbs, setShowThumbs] = useState(() => !window.matchMedia("(max-width: 700px)").matches);
  const [search, setSearch] = useState(false);
  const [term, setTerm] = useState("");
  const [matches, setMatches] = useState<TextMatch[]>([]);
  const [matchIndex, setMatchIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [readerMenu, setReaderMenu] = useState(false);
  const [activeTool, setActiveTool] = useState<PdfTool | null>(null);
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(fileDoc.pages);
  const [pdfLoadState, setPdfLoadState] = useState<
    "loading" | "ready" | "error"
  >(fileDoc.file ? "loading" : "ready");
  const [pdfLoadError, setPdfLoadError] = useState("");
  const [printing, setPrinting] = useState(false);
  const [printMessage, setPrintMessage] = useState("");
  const [printError, setPrintError] = useState("");
  const printJob = useRef<AbortController | null>(null);
  const printView = useRef<PreparedPdfPrint | null>(null);
  const handlePrint = useCallback(async () => {
    if (!pdfDocument || printJob.current) return;
    printView.current?.dispose();
    printView.current = null;
    setPrintError("");
    setPrintMessage("");

    // Browsers can print the original PDF directly, without putting it through
    // an HTML print layout or converting its pages to images.
    if (!isTauri() && fileDoc.file) {
      try {
        openOriginalPdfForPrinting(fileDoc.file);
        setPrintMessage("Opened the original PDF in a new tab. Use its Print button or Ctrl+P to print.");
      } catch (error) {
        setPrintError(error instanceof Error ? error.message : "Could not open the original PDF for printing.");
      }
      return;
    }

    const controller = new AbortController();
    printJob.current = controller;
    setPrinting(true);
    setPrintMessage("Preparing your document for printing...");
    try {
      const view = await preparePdfPrint(pdfDocument, {
        rotation,
        signal: controller.signal,
        onProgress: (current, total) => setPrintMessage(`Preparing page ${current} of ${total} for printing...`),
      });
      if (controller.signal.aborted) { view.dispose(); return; }
      printView.current = view;
      view.print();
    } catch (error) {
      printView.current?.dispose();
      printView.current = null;
      if (!controller.signal.aborted) setPrintError(error instanceof Error ? error.message : "Could not prepare this PDF for printing.");
    } finally {
      if (printJob.current === controller) printJob.current = null;
      if (!controller.signal.aborted) { setPrinting(false); setPrintMessage(""); }
    }
  }, [pdfDocument, fileDoc.file, rotation]);
  useEffect(() => () => {
    printJob.current?.abort();
    printView.current?.dispose();
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setSearch(true);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
        event.preventDefault();
        void handlePrint();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlePrint]);
  useEffect(() => {
    let cancelled = false;
    let loadingTask:
      | {
          destroy: () => Promise<void>;
          promise: Promise<PDFDocumentProxy>;
        }
      | undefined;
    setPdfDocument(null);
    setPageCount(fileDoc.pages);
    setPage(fileDoc.lastPage ?? 1);
    setPdfLoadError("");

    if (!fileDoc.file) {
      setPdfLoadState("ready");
      return;
    }

    setPdfLoadState("loading");
    const loadPdf = async () => {
      try {
        const [pdfjs, worker] = await Promise.all([
          import("pdfjs-dist/legacy/build/pdf.mjs"),
          import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
        ]);
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        loadingTask = pdfjs.getDocument({
          data: new Uint8Array(await fileDoc.file!.arrayBuffer()),
          ...pdfjsAssetOptions,
        });
        const loadedPdf = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }
        setPdfDocument(loadedPdf);
        setPageCount(loadedPdf.numPages);
        setPage(Math.min(fileDoc.lastPage ?? 1, loadedPdf.numPages));
        if (fileDoc.pages !== loadedPdf.numPages) onDocumentUpdate({ pages: loadedPdf.numPages });
        setPdfLoadState("ready");
      } catch (error) {
        if (cancelled) return;
        setPdfLoadState("error");
        setPdfLoadError(
          error instanceof Error
            ? error.message
            : "This PDF could not be opened.",
        );
      }
    };
    void loadPdf();

    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [fileDoc.file, fileDoc.id]);
  useEffect(() => {
    if (pdfDocument && page >= 1 && page <= pdfDocument.numPages) onPageChange(page);
  }, [page, pdfDocument, onPageChange]);
  useEffect(() => {
    let cancelled = false;
    const query = term.trim();
    setMatches([]);
    setMatchIndex(0);
    setSearchError("");
    if (!pdfDocument || !query) { setSearching(false); return; }
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const found: TextMatch[] = [];
      try {
        for (let n = 1; n <= pdfDocument.numPages; n++) {
          const content = await (await pdfDocument.getPage(n)).getTextContent();
          if (cancelled) return;
          found.push(...findTextMatches(pageText(content), query, n));
        }
        if (!cancelled) { setMatches(found); if (found.length) setPage(found[0].page); }
      } catch (error) { if (!cancelled) { console.error("Unable to search PDF", error); setSearchError("Search failed"); } }
      finally { if (!cancelled) setSearching(false); }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [pdfDocument, term]);
  const pageMatches = useMemo(() => matches.filter((match) => match.page === page), [matches, page]);
  const changePage = (value: number) =>
    setPage(Math.max(1, Math.min(pageCount, value)));
  const closeReader = () => { onDocumentUpdate({ lastPage: page }); onBack(); };
  const moveMatch = (direction: number) => {
    if (!matches.length) return;
    const next = (matchIndex + direction + matches.length) % matches.length;
    setMatchIndex(next);
    setPage(matches[next].page);
  };
  return (
    <main className="reader-screen">
      <header className="reader-topbar">
        <div className="reader-file">
          <button
            className="reader-home-button"
            aria-label="Back to home"
            title="Back to home"
            onClick={closeReader}
          >
            <ArrowLeft size={18} />
            <span>Home</span>
          </button>
          <span className="reader-file-icon">
            <span>PDF</span>
          </span>
          <div className="reader-filename">
            <strong>{fileDoc.name}</strong>
            <span>
              {fileDoc.size} <i /> {pageCount} pages
            </span>
          </div>
          <button
            className="icon-button file-menu"
            aria-label="Document options"
            onClick={() => setReaderMenu((v) => !v)}
          >
            <ChevronDown size={16} />
          </button>
          {readerMenu && (
            <div className="reader-dropdown">
              <button onClick={closeReader}>Close document</button>
              <button disabled={!pdfDocument || printing} onClick={() => { setReaderMenu(false); void handlePrint(); }}>Print document</button>
            </div>
          )}
        </div>
        <div className="reader-top-actions">
          <TopToolsMenu
            reader
            onOpenTool={setActiveTool}
            onBrowseAll={() => { onDocumentUpdate({ lastPage: page }); onTools(); }}
          />
          <span className="top-separator" />
          <button
            className="icon-button"
            aria-label="Download"
            onClick={() => {
              const a = document.createElement("a");
              const file =
                fileDoc.file ??
                new Blob([createPreviewPdf()], { type: "application/pdf" });
              const url = URL.createObjectURL(file);
              a.href = url;
              a.download = fileDoc.name;
              a.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            <Download size={17} />
          </button>
          <button
            className="icon-button"
            aria-label="Print"
            title="Print PDF"
            disabled={!pdfDocument || printing}
            onClick={() => void handlePrint()}
          >
            <Printer size={17} />
          </button>
        </div>
      </header>
      {(printing || printError || printMessage) && (
        <div className={`reader-print-message ${printError ? "is-error" : ""}`} role={printError ? "alert" : "status"}>
          <span>{printError || printMessage}</span>
          {!printing && <button onClick={() => { setPrintError(""); setPrintMessage(""); }} aria-label="Dismiss print message"><X size={16} /></button>}
        </div>
      )}
      <div className="reader-toolbar">
        <div className="toolbar-group">
          <button
            className="tool-text-button"
            onClick={() => setShowThumbs((v) => !v)}
            aria-label={showThumbs ? "Hide page thumbnails" : "Show page thumbnails"}
            aria-expanded={showThumbs}
            aria-controls="reader-thumbnails"
          >
            <PanelLeft size={17} />
            <span>Pages</span>
          </button>
          <span className="toolbar-separator" />
        </div>
        <div className="toolbar-group page-nav">
          <button
            className="icon-button"
            onClick={() => changePage(page - 1)}
            aria-label="Previous page"
            disabled={page <= 1}
          >
            <ChevronLeft size={17} />
          </button>
          <input
            aria-label="Current page"
            type="number"
            min={1}
            max={pageCount}
            value={page}
            onChange={(e) => changePage(Number(e.target.value) || 1)}
          />
          <span className="page-total">/ {pageCount}</span>
          <button
            className="icon-button"
            onClick={() => changePage(page + 1)}
            aria-label="Next page"
            disabled={page >= pageCount}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        {fileDoc.file && (
          <>
            <button
              className="tool-text-button reader-remove-page"
              onClick={() => setActiveTool("remove")}
              title="Remove the current page"
            >
              <Trash2 size={15} />
              <span>Remove page</span>
            </button>
            <button
              className="tool-text-button reader-organize-pages"
              onClick={() => setActiveTool("organize")}
              title="Add or rearrange pages"
            >
              <Files size={15} />
              <span>Organize</span>
            </button>
          </>
        )}
        <span className="toolbar-spacer" />
        <div className="toolbar-group zoom-group">
          <button
            className="icon-button"
            aria-label="Zoom out"
            onClick={() => setZoom((v) => Math.max(50, v - 10))}
          >
            <Minus size={16} />
          </button>
          <button className="zoom-value" onClick={() => setZoom(100)}>
            {zoom}%
          </button>
          <button
            className="icon-button"
            aria-label="Zoom in"
            onClick={() => setZoom((v) => Math.min(160, v + 10))}
          >
            <ZoomIn size={16} />
          </button>
          <span className="toolbar-separator" />
          <button
            className="icon-button"
            aria-label="Rotate page"
            onClick={() => setRotation((v) => v + 90)}
          >
            <RotateCw size={16} />
          </button>
          <button
            className="icon-button"
            aria-label="Full screen"
            title="Full screen"
            onClick={() => document.documentElement.requestFullscreen?.()}
          >
            <Expand size={15} />
          </button>
        </div>
      </div>
      {search && (
        <div className="reader-search">
          <Search size={16} />
          <input
            autoFocus
            placeholder="Find in document..."
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") { event.preventDefault(); moveMatch(event.shiftKey ? -1 : 1); }
              if (event.key === "Escape") { setSearch(false); setTerm(""); }
            }}
          />
          <span role="status">{!term.trim() ? "" : searching ? "Searching…" : searchError || (matches.length ? `${matchIndex + 1} of ${matches.length} matches` : "No matches")}</span>
          <button onClick={() => moveMatch(-1)} disabled={!matches.length} aria-label="Previous matching page"><ChevronLeft size={16} /></button>
          <button onClick={() => moveMatch(1)} disabled={!matches.length} aria-label="Next matching page"><ChevronRight size={16} /></button>
          <button
            onClick={() => {
              setSearch(false);
              setTerm("");
            }}
            aria-label="Close search"
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="reader-workspace">
        {showThumbs && (
          <aside className="thumbnail-rail" id="reader-thumbnails" aria-label="Page thumbnails">
            <div className="thumb-heading">
              PAGES <span>{pageCount}</span>
            </div>
            {Array.from(
              { length: pageCount },
              (_, index) => index + 1,
            ).map((n) => (
              <button
                key={n}
                className={`thumbnail-item ${page === n ? "current" : ""}`}
                onClick={() => changePage(n)}
                aria-label={`Go to page ${n}`}
                aria-current={page === n ? "page" : undefined}
              >
                {pdfDocument ? (
                  <LazyThumbnail pdf={pdfDocument} pageNumber={n} />
                ) : (
                  <div className="thumbnail-paper">
                    <span className="thumb-kicker">
                      {n === 1 ? "PDFLY JOURNAL" : "SECTION 0" + n}
                    </span>
                    <span className="thumb-heading-lines" />
                    <span className="thumb-body-lines" />
                    <span className="thumb-mark" />
                  </div>
                )}
                <span>{n}</span>
              </button>
            ))}
          </aside>
        )}
        <section className="canvas-area">
          <div className="canvas-toolbar">
            <div className="canvas-location">
              <span className="reader-mode-dot" />
              <span>Reading</span>
              <span className="reader-location-divider" />
              <strong>Page {page} of {pageCount}</strong>
            </div>
            <button
              className="canvas-search-button"
              onClick={() => setSearch((v) => !v)}
              aria-expanded={search}
            >
              <Search size={15} /> Find
            </button>
          </div>
          <div className="page-stage">
            {fileDoc.file ? (
              pdfDocument ? (
                <PdfCanvas
                  key={`${fileDoc.id}-page-${page}-${rotation}`}
                  pdf={pdfDocument}
                  pageNumber={page}
                  zoom={zoom}
                  rotation={rotation}
                  matches={pageMatches}
                  activeMatch={matches[matchIndex]?.page === page ? matches[matchIndex] : undefined}
                />
              ) : (
                <div className="pdf-load-placeholder" role="status">
                  {pdfLoadState === "loading" ? (
                    <>
                      <span className="spinning-indicator" />
                      <strong>Opening your PDF…</strong>
                      <span>Loading the document on this device</span>
                    </>
                  ) : pdfLoadState === "error" ? (
                    <>
                      <strong>Couldn’t open this PDF</strong>
                      <span>{pdfLoadError}</span>
                      <button className="button-secondary" onClick={onBack}>
                        Back to library
                      </button>
                    </>
                  ) : null}
                </div>
              )
            ) : (
              <article
                className="pdf-page"
                style={{
                  transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
                }}
              >
                {page === 1 ? (
                  <div className="cover-layout">
                    <div className="mock-brand">
                      pdfly<span> / JOURNAL</span>
                    </div>
                    <div className="cover-label">
                      THE CLARITY ISSUE <span>— 2024</span>
                    </div>
                    <h1>
                      Make space
                      <br />
                      for <em>good</em>
                      <br />
                      ideas.
                    </h1>
                    <div className="cover-rule" />
                    <p className="cover-subtitle">
                      A field guide to thoughtful work
                      <br />
                      and the people who do it.
                    </p>
                    <div className="cover-art">
                      <div className="art-circle" />
                      <div className="art-arc" />
                      <div className="art-line" />
                      <span>01</span>
                    </div>
                    <div className="cover-bottom">
                      <span>PDFLY STUDIO</span>
                      <span>VOL. 01 &nbsp; · &nbsp; 2024</span>
                    </div>
                  </div>
                ) : (
                  <div className="article-layout">
                    <div className="article-running-head">
                      <span>PDFLY / JOURNAL</span>
                      <span>THE CLARITY ISSUE · 2024</span>
                    </div>
                    <div className="article-section-tag">
                      0{page - 1} &nbsp; / &nbsp; FIELD NOTES
                    </div>
                    <h1>
                      The case for
                      <br />
                      <em>slowing down.</em>
                    </h1>
                    <p className="article-deck">
                      In a world that asks us to move faster, clarity comes from
                      knowing when to pause.
                    </p>
                    <div className="article-byline">
                      WORDS BY ELLIS MORGAN &nbsp; · &nbsp; 8 MIN READ
                    </div>
                    <div className="article-columns">
                      <div>
                        <p className="drop-cap">
                          We’ve come to believe that the best work happens at
                          speed. Faster decisions, tighter timelines, more
                          output. But the most meaningful work rarely begins
                          with urgency. It begins with a little space.
                        </p>
                        <p>
                          Space to notice what matters. To ask a better
                          question. To let an idea breathe before we decide what
                          it should become.
                        </p>
                        <h3>Room to think</h3>
                        <p>
                          We can create the conditions for clearer thinking. A
                          calmer desk, a slower morning, a page with nothing on
                          it yet. Small choices that invite us to pay attention.
                        </p>
                      </div>
                      <div>
                        <p>
                          Attention is not a resource to be optimized. It is a
                          practice, one that asks us to be present with the work
                          in front of us. When we make room for this kind of
                          focus, we make room for better ideas.
                        </p>
                        <p>
                          That doesn’t mean doing less for the sake of it. It
                          means choosing the right things, and giving them the
                          care they deserve.
                        </p>
                        <div className="article-quote">
                          “Clarity is a quiet kind of progress.”
                          <span>— A NOTE TO OURSELVES</span>
                        </div>
                        <p>
                          So take the long way around. Leave a margin. Let the
                          silence do a little work.
                        </p>
                      </div>
                    </div>
                    <div className="article-footer">
                      <span>PDFLY STUDIO</span>
                      <span>{page}</span>
                    </div>
                  </div>
                )}
              </article>
            )}
          </div>
        </section>
        <aside className="reader-tool-rail" aria-label="Document tools">
          <div className="reader-tool-rail-heading">TOOLS</div>
          <span className="reader-rail-divider" />
          <button className="reader-rail-tool" onClick={() => setSearch(true)}>
            <Search size={18} /><span>Find</span>
          </button>
          <button className="reader-rail-tool" onClick={() => setRotation((v) => v + 90)}>
            <RotateCw size={18} /><span>Rotate</span>
          </button>
          <button className="reader-rail-tool" onClick={() => { onDocumentUpdate({ lastPage: page }); onTools(); }}>
            <Files size={18} /><span>All tools</span>
          </button>
        </aside>
      </div>
      {activeTool && (
        <PdfTools
          tool={activeTool}
          onClose={() => setActiveTool(null)}
          onHome={closeReader}
          initialFile={fileDoc.file}
          initialPage={page}
        />
      )}
    </main>
  );
}

function LazyThumbnail({ pdf, pageNumber }: { pdf: PDFDocumentProxy; pageNumber: number }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { root: element.closest(".thumbnail-rail"), rootMargin: "200px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return <div ref={setElement} style={{ minHeight: 112, minWidth: 82 }}>{visible && <PdfCanvas pdf={pdf} pageNumber={pageNumber} thumbnail />}</div>;
}
