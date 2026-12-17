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
        const fitScale = thumbnail
          ? Math.min(82 / viewport.width, 112 / viewport.height)
          : Math.min(2, window.devicePixelRatio || 1);
        const renderViewport = page.getViewport({
          scale: fitScale,
          rotation: effectiveRotation,
        });
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Unable to create a PDF canvas.");

        canvas.width = Math.ceil(renderViewport.width);
        canvas.height = Math.ceil(renderViewport.height);
        const displayWidth = thumbnail ? renderViewport.width : viewport.width;
        const displayHeight = thumbnail
          ? renderViewport.height
          : viewport.height;
        canvas.style.width = `${displayWidth}px`;
        canvas.style.height = `${displayHeight}px`;
        setSize({ width: displayWidth, height: displayHeight });

        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport: renderViewport,
        });
        await renderTask.promise;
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
    };
  }, [pdf, pageNumber, rotation, thumbnail]);

  return (
    <div
      className={`rendered-pdf-page ${thumbnail ? "rendered-pdf-thumbnail" : ""}`}
      style={{
        width: size.width || undefined,
        height: size.height || undefined,
        transform: thumbnail ? undefined : `scale(${zoom / 100})`,
      }}
    >
      <canvas ref={canvasRef} aria-label={`PDF page ${pageNumber}`} />
    </div>
  );
}
