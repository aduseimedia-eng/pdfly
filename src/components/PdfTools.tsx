import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Combine,
  FileType2,
  FileUp,
  LoaderCircle,
  Trash2,
  X,
} from "lucide-react";
import { convertPdfToWord, downloadBlob, mergePdfFiles } from "../lib/pdfTools";

export type PdfTool = "merge" | "word";

type Props = { tool: PdfTool; onClose: () => void };

export default function PdfTools({ tool, onClose }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isMerge = tool === "merge";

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
    if (!files.length || (isMerge && files.length < 2)) return;
    setWorking(true);
    setError("");
    setComplete(false);
    try {
      if (isMerge) {
        const blob = await mergePdfFiles(files);
        downloadBlob(blob, "pdfly-merged.pdf");
      } else {
        const blob = await convertPdfToWord(files[0]);
        const filename = files[0].name.replace(/\.pdf$/i, "") || "document";
        downloadBlob(blob, `${filename}.docx`);
      }
      setComplete(true);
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
              {isMerge ? <Combine size={19} /> : <FileType2 size={19} />}
            </div>
            <div>
              <h2 id="tool-title">{isMerge ? "Merge PDFs" : "PDF to Word"}</h2>
              <p>
                {isMerge
                  ? "Combine files in the order you choose."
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
          {!isMerge && (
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
            disabled={working || !files.length || (isMerge && files.length < 2)}
            onClick={runTool}
          >
            {working ? (
              <LoaderCircle className="spinning" size={16} />
            ) : isMerge ? (
              <Combine size={16} />
            ) : (
              <FileType2 size={16} />
            )}
            {working
              ? "Processing..."
              : isMerge
                ? "Merge PDFs"
                : "Convert to Word"}
          </button>
        </footer>
      </section>
    </div>
  );
}
