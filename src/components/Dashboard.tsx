import {
  ArrowUpRight,
  ChevronDown,
  Clock3,
  Combine,
  FileUp,
  FileType2,
  Grid2X2,
  House,
  List,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import DocumentCard from "./DocumentCard";
import Brand from "./Brand";
import PdfTools, { type PdfTool } from "./PdfTools";
import TopToolsMenu from "./TopToolsMenu";
import ToolCatalog from "./ToolCatalog";
import type { NavigationItem, PdfDocument } from "../types";

type Props = {
  active: NavigationItem;
  onNavigate: (item: NavigationItem) => void;
  onOpen: (doc: PdfDocument) => void;
  docs: PdfDocument[];
  onStar: (id: string) => void;
  onUpload: (file: File) => void;
  onOpenSidebar: () => void;
};

export default function Dashboard({
  active,
  onNavigate,
  onOpen,
  docs,
  onStar,
  onUpload,
  onOpenSidebar,
}: Props) {
  const [query, setQuery] = useState("");
  const [dragging, setDragging] = useState(false);
  const [list, setList] = useState(false);
  const [activeTool, setActiveTool] = useState<PdfTool | null>(null);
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
          <Brand />
          <span className="header-nav-divider" />
          <button
            className={`header-nav-link ${active !== "PDF Tools" ? "active" : ""}`}
            onClick={() => onNavigate("Home")}
          >
            <House size={15} /> <span>Library</span>
          </button>
          <TopToolsMenu
            onOpenTool={setActiveTool}
            onBrowseAll={() => onNavigate("PDF Tools")}
          />
        </div>
        <div className="header-tools">
          <label className="search-box" hidden={active === "PDF Tools"}>
            <Search size={17} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents..."
            />
            <kbd>⌘ K</kbd>
          </label>
          <span className="free-pill">FREE · NO SIGN-IN</span>
        </div>
      </header>
      <div className="dashboard-content">
        {active === "PDF Tools" && <ToolCatalog onSelect={setActiveTool} />}
        <section className="welcome-row" hidden={active === "PDF Tools"}>
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> FREE PDF READER
            </div>
            <h1>
              {title}
              <span className="heading-period">.</span>
            </h1>
            <p>Read, merge, and convert PDFs. No account needed.</p>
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
            onChange={(e) => {
              acceptFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </section>
        {active === "Home" && (
          <section className="upload-panel">
            <div className="upload-icon">
              <FileUp size={20} />
            </div>
            <div className="upload-copy">
              <strong>Open a PDF from your device</strong>
              <span>Read and work with files locally, without signing in</span>
            </div>
            <button
              className="button-secondary"
              onClick={() => inputRef.current?.click()}
            >
              Browse files <ArrowUpRight size={14} />
            </button>
            <span className="upload-type">FREE · PRIVATE · LOCAL</span>
          </section>
        )}
        <section className="free-tools-section" hidden={active === "PDF Tools"}>
          <div className="free-tools-heading">
            <div>
              <div className="section-eyebrow">FREE TOOLS · NO ACCOUNT</div>
              <h2>Make more of your PDFs</h2>
            </div>
            <span className="local-processing">Processed on your device</span>
          </div>
          <div className="free-tools-grid">
            <button
              className="free-tool-card"
              onClick={() => setActiveTool("merge")}
            >
              <span className="free-tool-icon">
                <Combine size={20} />
              </span>
              <span className="free-tool-copy">
                <strong>Merge PDFs</strong>
                <small>Combine files in your chosen order</small>
              </span>
              <ArrowUpRight size={16} className="free-tool-arrow" />
            </button>
            <button
              className="free-tool-card"
              onClick={() => setActiveTool("word")}
            >
              <span className="free-tool-icon word-icon">
                <FileType2 size={20} />
              </span>
              <span className="free-tool-copy">
                <strong>Convert to Word</strong>
                <small>Make PDF text editable in Word</small>
              </span>
              <ArrowUpRight size={16} className="free-tool-arrow" />
            </button>
          </div>
        </section>
        <section className="documents-section" hidden={active === "PDF Tools"}>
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
        <footer className="dashboard-footer" hidden={active === "PDF Tools"}>
          <span>
            PDFly <span className="footer-dot">·</span> Read with clarity
          </span>
          <span>Free to use · No sign-in required</span>
        </footer>
      </div>
      {activeTool && (
        <PdfTools tool={activeTool} onClose={() => setActiveTool(null)} />
      )}
    </main>
  );
}
