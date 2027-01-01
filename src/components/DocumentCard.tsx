import { FileText, Star, Trash2 } from "lucide-react";
import type { PdfDocument } from "../types";

export default function DocumentCard({
  document,
  onOpen,
  onStar,
  onRemove,
}: {
  document: PdfDocument;
  onOpen: () => void;
  onStar: () => void;
  onRemove: () => void;
}) {
  return (
    <article className="document-card">
      <button
        className="card-preview"
        onClick={onOpen}
        aria-label={`Open ${document.name}`}
      >
        <div className={`mini-page mini-${document.color}`}>
          <span className="mini-brand">PDF</span>
          <span className="mini-title">{document.name}</span>
          <span className="mini-lines" />
          <span className="mini-footer">PDFLY · {document.pages ? `${document.pages} PAGES` : "PDF DOCUMENT"}</span>
        </div>
        <span className="pdf-tag">
          <FileText size={12} /> PDF
        </span>
      </button>
      <div className="card-info">
        <button className="card-name" onClick={onOpen}>
          {document.name}
        </button>
        <div className="card-meta">
          <span>{document.size}</span>
          <i /> <span>{document.lastOpened ? new Date(document.lastOpened).toLocaleDateString() : document.opened}</span>
        </div>
        <div className="card-actions">
          <button
            className={`icon-button star-button ${document.starred ? "is-starred" : ""}`}
            aria-label={
              document.starred ? "Remove from starred" : "Add to starred"
            }
            onClick={onStar}
          >
            <Star size={16} fill={document.starred ? "currentColor" : "none"} />
          </button>
          <button className="icon-button" aria-label={`Remove ${document.name} from library`} title="Remove from library" onClick={onRemove}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}
