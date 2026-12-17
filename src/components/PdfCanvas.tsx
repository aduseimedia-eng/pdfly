import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

type Props = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  zoom?: number;
  rotation?: number;
  thumbnail?: boolean;
};

export default function PdfCanvas({
  pdf,
  pageNumber,
  zoom = 100,
  rotation = 0,
  thumbnail = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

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
            const availableHeight = Math.max(
              320,
              (stage?.clientHeight ?? 820) - 36,
            );
            displayScale =
              Math.min(
                availableWidth / viewport.width,
                availableHeight / viewport.height,
                1.35,
              ) *
              (zoom / 100);
          }

          const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
          const renderViewport = page.getViewport({
            scale: displayScale * pixelRatio,
            rotation: effectiveRotation,
          });
          const displayWidth = viewport.width * displayScale;
          const displayHeight = viewport.height * displayScale;
          canvas.width = Math.ceil(renderViewport.width);
          canvas.height = Math.ceil(renderViewport.height);
          canvas.style.width = `${displayWidth}px`;
          canvas.style.height = `${displayHeight}px`;
          setSize({ width: displayWidth, height: displayHeight });

          renderTask = page.render({
            canvas,
            canvasContext: context,
            viewport: renderViewport,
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
  }, [pdf, pageNumber, rotation, thumbnail, zoom]);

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
    </div>
  );
}
