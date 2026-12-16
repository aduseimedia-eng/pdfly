import { FileText, MoreHorizontal, Star } from "lucide-react";
import type { PdfDocument } from "../types";

export default function DocumentCard({
  document,
  onOpen,
  onStar,
}: {
  document: PdfDocument;
  onOpen: () => void;
  onStar: () => void;
}) {
  return (
    <article className="document-card">
      <button
        className="card-preview"
        onClick={onOpen}
        aria-label={`Open ${document.name}`}
      >
        <div className={`mini-page mini-${document.color}`}>
          <span className="mini-brand">
            {document.kind === "report"
              ? "A"
              : document.kind === "guide"
                ? "D"
                : document.kind === "notes"
                  ? "R"
                  : "Q"}
          </span>
          <span className="mini-title">
            {document.kind === "report"
              ? "Annual\nReport"
              : document.kind === "guide"
                ? "Design\nSystems"
                : document.kind === "notes"
                  ? "Research\nFindings"
                  : "Strategy\nProposal"}
          </span>
          <span className="mini-lines" />
          <span className="mini-footer">PDFLY · {document.pages} PAGES</span>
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
          <i /> <span>{document.opened}</span>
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
          <button className="icon-button" aria-label="More options">
            <MoreHorizontal size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}
