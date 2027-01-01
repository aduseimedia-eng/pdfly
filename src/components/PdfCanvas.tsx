import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { TextMatch } from "../lib/textSearch";

type Props = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  zoom?: number;
  rotation?: number;
  thumbnail?: boolean;
  fitMode?: "width" | "page";
  matches?: TextMatch[];
  activeMatch?: TextMatch;
};

export default function PdfCanvas({
  pdf,
  pageNumber,
  zoom = 100,
  rotation = 0,
  thumbnail = false,
  fitMode = "width",
  matches = [],
  activeMatch,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, scale: 0 });

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | undefined;
    let resizeObserver: ResizeObserver | undefined;

    const renderPage = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const effectiveRotation =
          (((page.rotate + rotation) % 360) + 360) % 360;
        const viewport = page.getViewport({
          scale: 1,
          rotation: effectiveRotation,
        });
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Unable to create a PDF canvas.");

        const render = () => {
          if (cancelled) return;
          renderTask?.cancel();

          let displayScale: number;
          if (thumbnail) {
            displayScale = Math.min(82 / viewport.width, 112 / viewport.height);
          } else {
            const stage = canvas.closest(".page-stage");
            const availableWidth = Math.max(
              240,
              (stage?.clientWidth ?? 720) - 64,
            );
            const widthScale = Math.min(840, availableWidth) / viewport.width;
            const heightScale = Math.max(120, (stage?.clientHeight ?? viewport.height) - 48) / viewport.height;
            displayScale = (fitMode === "page" ? Math.min(widthScale, heightScale) : widthScale) * (zoom / 100);
          }

          const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
          const renderViewport = page.getViewport({
            scale: displayScale,
            rotation: effectiveRotation,
          });
          const displayWidth = renderViewport.width;
          const displayHeight = renderViewport.height;
          canvas.width = Math.ceil(displayWidth * pixelRatio);
          canvas.height = Math.ceil(displayHeight * pixelRatio);
          canvas.style.width = `${displayWidth}px`;
          canvas.style.height = `${displayHeight}px`;
          setSize((previous) => previous.width === displayWidth && previous.height === displayHeight && previous.scale === displayScale ? previous : { width: displayWidth, height: displayHeight, scale: displayScale });

          renderTask = page.render({
            canvas,
            canvasContext: context,
            viewport: renderViewport,
            transform:
              pixelRatio === 1
                ? undefined
                : [pixelRatio, 0, 0, pixelRatio, 0, 0],
          });
          void renderTask.promise.catch((error: unknown) => {
            if (
              !cancelled &&
              !(
                error instanceof Error &&
                error.name === "RenderingCancelledException"
              )
            ) {
              console.error("Unable to render PDF page", error);
            }
          });
        };

        if (!thumbnail) {
          const stage = canvas.closest(".page-stage");
          if (stage) {
            resizeObserver = new ResizeObserver(render);
            resizeObserver.observe(stage);
          }
        }
        render();
      } catch (error) {
        if (
          !cancelled &&
          !(
            error instanceof Error &&
            error.name === "RenderingCancelledException"
          )
        ) {
          console.error("Unable to render PDF page", error);
        }
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      resizeObserver?.disconnect();
    };
  }, [pdf, pageNumber, rotation, thumbnail, zoom, fitMode]);

  useEffect(() => {
    const container = textLayerRef.current;
    if (thumbnail || !container || !size.scale) return;
    let cancelled = false;
    let layer: { cancel: () => void } | undefined;
    container.replaceChildren();
    const renderText = async () => {
      try {
        const [page, pdfjs] = await Promise.all([pdf.getPage(pageNumber), import("pdfjs-dist/legacy/build/pdf.mjs")]);
        const content = await page.getTextContent();
        if (cancelled) return;
        const viewport = page.getViewport({ scale: size.scale, rotation: (((page.rotate + rotation) % 360) + 360) % 360 });
        container.style.setProperty("--total-scale-factor", String(viewport.scale * viewport.userUnit));
        const textLayer = new pdfjs.TextLayer({ textContentSource: content, container, viewport });
        layer = textLayer;
        await textLayer.render();
        if (cancelled) return;
        let offset = 0;
        let index = 0;
        let matchCursor = 0;
        for (const item of content.items) {
          if (!("str" in item)) continue;
          const span = textLayer.textDivs[index++];
          const start = offset;
          const end = start + item.str.length;
          while (matchCursor < matches.length && matches[matchCursor].end <= start) matchCursor++;
          const relevant: TextMatch[] = [];
          for (let i = matchCursor; i < matches.length && matches[i].start < end; i++) relevant.push(matches[i]);
          if (span && relevant.length) {
            const fragment = document.createDocumentFragment();
            let cursor = 0;
            for (const match of relevant) {
              const from = Math.max(0, match.start - start);
              const to = Math.min(item.str.length, match.end - start);
              fragment.append(document.createTextNode(item.str.slice(cursor, from)));
              const mark = document.createElement("mark");
              mark.className = match === activeMatch ? "search-highlight selected" : "search-highlight";
              mark.textContent = item.str.slice(from, to);
              fragment.append(mark);
              cursor = to;
            }
            fragment.append(document.createTextNode(item.str.slice(cursor)));
            span.replaceChildren(fragment);
          }
          offset = end + (item.hasEOL ? 1 : 0);
        }
        container.querySelector(".search-highlight.selected")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      } catch (error) {
        if (!cancelled) console.error("Unable to render selectable PDF text", error);
      }
    };
    void renderText();
    return () => { cancelled = true; layer?.cancel(); container.replaceChildren(); };
  }, [pdf, pageNumber, rotation, size.scale, thumbnail, matches, activeMatch]);

  return (
    <div
      className={`rendered-pdf-page ${
        thumbnail ? "rendered-pdf-thumbnail" : ""
      }`}
      style={{
        width: size.width || undefined,
        height: size.height || undefined,
      }}
    >
      <canvas ref={canvasRef} aria-label={`PDF page ${pageNumber}`} />
      {!thumbnail && <div ref={textLayerRef} className="pdf-text-layer" />}
    </div>
  );
}
