import {
  ArrowUpRight,
  ChevronDown,
  Clock3,
  FileUp,
  Grid2X2,
  List,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import DocumentCard from "./DocumentCard";
import type { NavigationItem, PdfDocument } from "../types";

type Props = {
  active: NavigationItem;
  onOpen: (doc: PdfDocument) => void;
  docs: PdfDocument[];
  onStar: (id: string) => void;
  onUpload: (file: File) => void;
  onOpenSidebar: () => void;
};

export default function Dashboard({
  active,
  onOpen,
  docs,
  onStar,
  onUpload,
  onOpenSidebar,
}: Props) {
  const [query, setQuery] = useState("");
  const [dragging, setDragging] = useState(false);
  const [list, setList] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = useMemo(
    () =>
      docs.filter(
        (doc) =>
          (active !== "Starred" || doc.starred) &&
          `${doc.name} ${doc.size}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [docs, query, active],
  );
  const title =
    active === "Home"
      ? "Your library"
      : active === "All Documents"
        ? "All documents"
        : active === "Starred"
          ? "Starred"
          : "Recently opened";
  const acceptFile = (file?: File) => {
    if (file) onUpload(file);
  };
  return (
    <main
      className="dashboard-main"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        acceptFile(e.dataTransfer.files[0]);
      }}
    >
      {dragging && (
        <div className="drop-overlay">
          <div>
            <FileUp size={30} />
            <strong>Drop your PDF here</strong>
            <span>We’ll add it to your library</span>
          </div>
        </div>
      )}
      <header className="dashboard-header">
        <div className="header-left">
          <button
            className="icon-button mobile-menu"
            onClick={onOpenSidebar}
            aria-label="Open navigation"
          >
            <Grid2X2 size={18} />
          </button>
          <div className="breadcrumbs">
            Workspace <span>/</span> <b>{active}</b>
          </div>
        </div>
        <div className="header-tools">
          <label className="search-box">
            <Search size={17} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents..."
            />
            <kbd>⌘ K</kbd>
          </label>
          <button className="avatar avatar-small" aria-label="Account">
            JD
          </button>
        </div>
      </header>
      <div className="dashboard-content">
        <section className="welcome-row">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> YOUR SPACE, IN FOCUS
            </div>
            <h1>
              {title}
              <span className="heading-period">.</span>
            </h1>
            <p>Everything you’ve been reading, all in one place.</p>
          </div>
          <button
            className="button-primary"
            onClick={() => inputRef.current?.click()}
          >
            <FileUp size={16} /> Open PDF
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => acceptFile(e.target.files?.[0])}
          />
        </section>
        {active === "Home" && (
          <section className="upload-panel">
            <div className="upload-icon">
              <FileUp size={20} />
            </div>
            <div className="upload-copy">
              <strong>Drop a PDF to get started</strong>
              <span>Bring your documents into your workspace</span>
            </div>
            <button
              className="button-secondary"
              onClick={() => inputRef.current?.click()}
            >
              Browse files <ArrowUpRight size={14} />
            </button>
            <span className="upload-type">PDF · MAX 50 MB</span>
          </section>
        )}
        <section className="documents-section">
          <div className="section-top">
            <div>
              <div className="section-eyebrow">
                <Clock3 size={14} /> YOUR LIBRARY
              </div>
              <h2>
                {active === "Home" ? "Recently opened" : title}
                <span className="document-count">
                  {shown.length.toString().padStart(2, "0")}
                </span>
              </h2>
            </div>
            <div className="section-controls">
              <button className="control-button">
                <SlidersHorizontal size={15} />
                <span>Filter</span>
                <ChevronDown size={13} />
              </button>
              <span className="control-divider" />
              <button
                className={`view-button ${!list ? "selected" : ""}`}
                onClick={() => setList(false)}
                aria-label="Grid view"
              >
                <Grid2X2 size={16} />
              </button>
              <button
                className={`view-button ${list ? "selected" : ""}`}
                onClick={() => setList(true)}
                aria-label="List view"
              >
                <List size={17} />
              </button>
            </div>
          </div>
          {shown.length ? (
            <div className={`document-grid ${list ? "document-list" : ""}`}>
              {shown.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  document={doc}
                  onOpen={() => onOpen(doc)}
                  onStar={() => onStar(doc.id)}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <Search size={21} />
              <strong>No documents found</strong>
              <span>Try another search or open a PDF to begin.</span>
            </div>
          )}
        </section>
        <section className="reading-note">
          <div className="note-icon">
            <Sparkles size={17} />
          </div>
          <p>
            <strong>A little more room to think.</strong>
            <span>Your documents stay right here, ready when you are.</span>
          </p>
          <span className="note-decoration">✳</span>
        </section>
        <footer className="dashboard-footer">
          <span>
            PDFly <span className="footer-dot">·</span> Read with clarity
          </span>
          <span>
            All changes saved <i className="saved-dot" />
          </span>
        </footer>
      </div>
    </main>
  );
}
