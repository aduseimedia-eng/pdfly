import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Combine,
  FileType2,
  FileUp,
  LoaderCircle,
  Signature,
  Trash2,
  X,
} from "lucide-react";
import {
  convertPdfToWord,
  downloadBlob,
  mergePdfFiles,
  removePdfPage,
  signPdf,
} from "../lib/pdfTools";

export type PdfTool = "merge" | "word" | "sign" | "remove";

type Props = {
  tool: PdfTool;
  onClose: () => void;
  initialFile?: File;
  initialPage?: number;
};

export default function PdfTools({
  tool,
  onClose,
  initialFile,
  initialPage = 1,
}: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [signatureMode, setSignatureMode] = useState<"draw" | "type">("draw");
  const [signatureText, setSignatureText] = useState("");
  const [signatureDrawn, setSignatureDrawn] = useState(false);
  const [pageNumber, setPageNumber] = useState(initialPage);
  const [preview, setPreview] = useState<{
    blob: Blob;
    filename: string;
    url: string;
  } | null>(null);
  const [placement, setPlacement] = useState<"left" | "center" | "right">(
    "center",
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const signatureRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const isMerge = tool === "merge";
  const isSign = tool === "sign";
  const isRemove = tool === "remove";
  const isWord = tool === "word";

  useEffect(() => {
    if (initialFile) setFiles([initialFile]);
    setPageNumber(initialPage);
  }, [initialFile, initialPage]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  const getSignaturePoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = signatureRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDrawing = (event: PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const canvas = signatureRef.current;
    const point = getSignaturePoint(event);
    const context = canvas?.getContext("2d");
    if (!canvas || !point || !context) return;
    canvas.setPointerCapture(event.pointerId);
    context.strokeStyle = "#282536";
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(point.x, point.y);
    drawingRef.current = true;
  };

  const drawSignature = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const point = getSignaturePoint(event);
    const context = signatureRef.current?.getContext("2d");
    if (!point || !context) return;
    context.lineTo(point.x, point.y);
    context.stroke();
    setSignatureDrawn(true);
  };

  const stopDrawing = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = signatureRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureDrawn(false);
  };

  const addFiles = (selected: FileList | null) => {
    if (!selected) return;
    setError("");
    setComplete(false);
    const pdfs = Array.from(selected).filter(
      (file) =>
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf"),
    );
    if (!pdfs.length) {
      setError("Choose a PDF file to continue.");
      return;
    }
    setFiles((current) => (isMerge ? [...current, ...pdfs] : [pdfs[0]]));
  };

  const moveFile = (index: number, direction: -1 | 1) => {
    setFiles((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const runTool = async () => {
    if (
      !files.length ||
      (isMerge && files.length < 2) ||
      (isSign && signatureMode === "type" && !signatureText.trim()) ||
      (isSign && signatureMode === "draw" && !signatureDrawn) ||
      (isRemove && pageNumber < 1)
    )
      return;
    setWorking(true);
    setError("");
    setComplete(false);
    try {
      if (isMerge) {
        const blob = await mergePdfFiles(files);
        setPreview({
          blob,
          filename: "pdfly-merged.pdf",
          url: URL.createObjectURL(blob),
        });
      } else if (isSign) {
        const canvas = signatureRef.current;
        const drawnSignature =
          signatureMode === "draw" && canvas && signatureDrawn
            ? new Uint8Array(
                await (
                  await fetch(canvas.toDataURL("image/png"))
                ).arrayBuffer(),
              )
            : undefined;
        const blob = await signPdf(
          files[0],
          pageNumber,
          placement,
          signatureText,
          drawnSignature,
        );
        const filename = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({
          blob,
          filename: `${filename}-signed.pdf`,
          url: URL.createObjectURL(blob),
        });
      } else if (isRemove) {
        const blob = await removePdfPage(files[0], pageNumber);
        const filename = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({
          blob,
          filename: `${filename}-edited.pdf`,
          url: URL.createObjectURL(blob),
        });
      } else {
        const blob = await convertPdfToWord(files[0]);
        const filename = files[0].name.replace(/\.pdf$/i, "") || "document";
        downloadBlob(blob, `${filename}.docx`);
        setComplete(true);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Something went wrong while processing the PDF.",
      );
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="tool-modal-backdrop" onMouseDown={onClose}>
      <section
        className="tool-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tool-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="tool-modal-header">
          <div className="tool-modal-heading">
            <div className="tool-modal-icon">
              {isMerge ? (
                <Combine size={19} />
              ) : isSign ? (
                <Signature size={19} />
              ) : isRemove ? (
                <Trash2 size={19} />
              ) : (
                <FileType2 size={19} />
              )}
            </div>
            <div>
              <h2 id="tool-title">
                {isMerge
                  ? "Merge PDFs"
                  : isSign
                    ? "Sign PDF"
                    : isRemove
                      ? "Remove a page"
                      : "PDF to Word"}
              </h2>
              <p>
                {isMerge
                  ? "Combine files in the order you choose."
                  : isSign
                    ? "Add a signature to a page and save a signed copy."
                    : isRemove
                      ? "Choose a page to remove, then preview the edited PDF."
                      : "Turn the text in a PDF into an editable Word document."}
              </p>
            </div>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="tool-modal-body">
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple={isMerge}
            hidden
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <button
            className="tool-file-picker"
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              addFiles(event.dataTransfer.files);
            }}
          >
            <span className="tool-upload-icon">
              <FileUp size={19} />
            </span>
            <strong>
              {files.length ? "Add more PDFs" : "Choose PDF files"}
            </strong>
            <span>
              {isMerge
                ? "Select two or more files, or drop them here"
                : "Select one file, or drop it here"}
            </span>
          </button>
          {isWord && (
            <p className="tool-hint">
              Selectable text is converted to editable Word content. Scanned
              pages and complex page layouts may need adjustments.
            </p>
          )}

          {files.length > 0 && (
            <div className="tool-file-list">
              <div className="tool-file-list-heading">
                <span>
                  {isMerge ? `FILES · ${files.length}` : "SELECTED FILE"}
                </span>
                {isMerge && <span>Use arrows to set order</span>}
              </div>
              {files.map((file, index) => (
                <div
                  className="tool-file-row"
                  key={`${file.name}-${file.lastModified}-${index}`}
                >
                  <span className="tool-file-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="tool-file-name" title={file.name}>
                    {file.name}
                  </span>
                  <span className="tool-file-size">
                    {file.size >= 1024 * 1024
                      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                      : `${Math.max(1, Math.round(file.size / 1024))} KB`}
                  </span>
                  <div className="tool-file-actions">
                    {isMerge && (
                      <>
                        <button
                          className="icon-button"
                          aria-label={`Move ${file.name} up`}
                          disabled={index === 0}
                          onClick={() => moveFile(index, -1)}
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`Move ${file.name} down`}
                          disabled={index === files.length - 1}
                          onClick={() => moveFile(index, 1)}
                        >
                          <ArrowDown size={15} />
                        </button>
                      </>
                    )}
                    <button
                      className="icon-button remove-file"
                      aria-label={`Remove ${file.name}`}
                      onClick={() =>
                        setFiles((current) =>
                          current.filter((_, fileIndex) => fileIndex !== index),
                        )
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isSign && files.length > 0 && (
            <div className="sign-options">
              <div className="sign-control-row">
                <label>
                  <span>Page</span>
                  <input
                    type="number"
                    min={1}
                    value={pageNumber}
                    onChange={(event) =>
                      setPageNumber(
                        Math.max(1, Number(event.target.value) || 1),
                      )
                    }
                  />
                </label>
                <label>
                  <span>Placement</span>
                  <select
                    value={placement}
                    onChange={(event) =>
                      setPlacement(event.target.value as typeof placement)
                    }
                  >
                    <option value="left">Bottom left</option>
                    <option value="center">Bottom center</option>
                    <option value="right">Bottom right</option>
                  </select>
                </label>
              </div>
              <div className="signature-mode-switch">
                <button
                  className={signatureMode === "draw" ? "selected" : ""}
                  onClick={() => setSignatureMode("draw")}
                >
                  Draw signature
                </button>
                <button
                  className={signatureMode === "type" ? "selected" : ""}
                  onClick={() => setSignatureMode("type")}
                >
                  Type signature
                </button>
              </div>
              {signatureMode === "draw" ? (
                <div className="signature-pad-wrap">
                  <canvas
                    ref={signatureRef}
                    className="signature-pad"
                    width={640}
                    height={180}
                    aria-label="Draw your signature here"
                    onPointerDown={startDrawing}
                    onPointerMove={drawSignature}
                    onPointerUp={stopDrawing}
                    onPointerCancel={stopDrawing}
                    onLostPointerCapture={stopDrawing}
                  />
                  <div className="signature-pad-caption">
                    <span>Draw your signature</span>
                    <button onClick={clearSignature} disabled={!signatureDrawn}>
                      Clear
                    </button>
                  </div>
                </div>
              ) : (
                <label className="typed-signature-field">
                  <span>Type your name</span>
                  <input
                    value={signatureText}
                    onChange={(event) => setSignatureText(event.target.value)}
                    placeholder="Your full name"
                    maxLength={80}
                  />
                  {signatureText && (
                    <span className="typed-signature-preview">
                      {signatureText}
                    </span>
                  )}
                </label>
              )}
              <p className="tool-hint">
                Your signature is added to a new local copy. The original PDF
                stays unchanged.
              </p>
            </div>
          )}

          {isRemove && files.length > 0 && (
            <div className="sign-options remove-page-options">
              <label className="remove-page-field">
                <span>Page to remove</span>
                <input
                  type="number"
                  min={1}
                  value={pageNumber}
                  onChange={(event) =>
                    setPageNumber(Math.max(1, Number(event.target.value) || 1))
                  }
                />
              </label>
              <p className="tool-hint">
                The original stays unchanged. PDFly will create a new copy for
                preview.
              </p>
            </div>
          )}

          {error && (
            <p className="tool-message tool-error" role="alert">
              {error}
            </p>
          )}
          {complete && (
            <p className="tool-message tool-success">
              <Check size={15} /> Done. Your download is ready.
            </p>
          )}
        </div>

        <footer className="tool-modal-footer">
          <span>Free to use · Files stay on your device</span>
          <button
            className="button-primary"
            disabled={
              working ||
              !files.length ||
              (isMerge && files.length < 2) ||
              (isSign && signatureMode === "draw" && !signatureDrawn) ||
              (isSign && signatureMode === "type" && !signatureText.trim()) ||
              (isRemove && pageNumber < 1)
            }
            onClick={runTool}
          >
            {working ? (
              <LoaderCircle className="spinning" size={16} />
            ) : isMerge ? (
              <Combine size={16} />
            ) : isSign ? (
              <Signature size={16} />
            ) : (
              <FileType2 size={16} />
            )}
            {working
              ? "Processing..."
              : isMerge
                ? "Preview merged PDF"
                : isSign
                  ? "Preview signed PDF"
                  : isRemove
                    ? "Preview edited PDF"
                    : "Convert to Word"}
          </button>
        </footer>
      </section>
      {preview && (
        <div
          className="pdf-preview-backdrop"
          onMouseDown={(event) => {
            event.stopPropagation();
            setPreview(null);
          }}
        >
          <section
            className="pdf-preview-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-preview-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="pdf-preview-header">
              <div>
                <h2 id="pdf-preview-title">
                  {isSign
                    ? "Signed PDF preview"
                    : isRemove
                      ? "Edited PDF preview"
                      : "Merged PDF preview"}
                </h2>
                <span>{preview.filename}</span>
              </div>
              <button
                className="icon-button"
                aria-label="Back to editing"
                onClick={() => setPreview(null)}
              >
                <X size={18} />
              </button>
            </header>
            <iframe
              className="pdf-preview-frame"
              src={preview.url}
              title={`${preview.filename} preview`}
            />
            <footer className="pdf-preview-footer">
              <button
                className="button-secondary"
                onClick={() => setPreview(null)}
              >
                Back to editing
              </button>
              <button
                className="button-primary"
                onClick={() => {
                  downloadBlob(preview.blob, preview.filename);
                  setPreview(null);
                  setComplete(true);
                }}
              >
                <FileUp size={16} /> Download PDF
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
