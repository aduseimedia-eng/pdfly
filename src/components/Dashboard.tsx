import {
  ArrowUpRight,
  ChevronDown,
  Clock3,
  Combine,
  FileImage,
  FileUp,
  FileType2,
  Files,
  Grid2X2,
  House,
  List,
  Search,
  SlidersHorizontal,
  RotateCw,
  QrCode,
  ShieldCheck,
  Stamp,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
  const homeTools: { name: string; description: string; icon: typeof Files; color: string; tool?: PdfTool }[] = [
    { name: "Split PDF", description: "Separate pages into individual files", icon: Files, color: "blue", tool: "split" },
    { name: "Merge PDF", description: "Combine PDFs in the order you want", icon: Combine, color: "orange", tool: "merge" },
    { name: "Compress PDF", description: "Make PDFs smaller with adjustable clarity", icon: FileType2, color: "red", tool: "compress" },
    { name: "PDF to JPG", description: "Turn PDF pages into images", icon: FileImage, color: "teal", tool: "pdf-jpg" },
    { name: "PDF to PNG", description: "Export clear, lossless page images", icon: FileImage, color: "teal", tool: "pdf-png" },
    { name: "PDF to QR Code", description: "Make a QR code from a shareable link", icon: QrCode, color: "slate", tool: "pdf-qr" },
    { name: "JPG to PDF", description: "Create a PDF from your images", icon: FileImage, color: "green", tool: "jpg-pdf" },
    { name: "PDF to Word", description: "Keep page visuals and edit extracted text", icon: FileType2, color: "amber", tool: "word" },
    { name: "Organize PDF", description: "Reorder or remove pages", icon: Grid2X2, color: "purple", tool: "organize" },
    { name: "Add watermark", description: "Stamp text or an image on pages", icon: Stamp, color: "pink", tool: "watermark" },
    { name: "Rotate PDF", description: "Rotate pages to the right direction", icon: RotateCw, color: "rose", tool: "rotate" },
    { name: "Protect PDF", description: "Keep a PDF private with a password", icon: ShieldCheck, color: "slate", tool: "protect" },
  ];
  const [query, setQuery] = useState("");
  const [dragging, setDragging] = useState(false);
  const [list, setList] = useState(false);
  const [activeTool, setActiveTool] = useState<PdfTool | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (active !== "Home" || window.location.hash !== "#home-footer") return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("home-footer")?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active]);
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
            className={`header-nav-link ${active === "Home" ? "active" : ""}`}
            onClick={() => onNavigate("Home")}
          >
            <House size={15} /> <span>Home</span>
          </button>
          <TopToolsMenu
            onOpenTool={setActiveTool}
            onBrowseAll={() => onNavigate("PDF Tools")}
          />
        </div>
        <div className="header-tools">
          <label className="search-box" hidden={active === "PDF Tools" || active === "Home"}>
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
        {active === "PDF Tools" && <ToolCatalog onSelect={setActiveTool} />}
        {active === "Home" && (
          <section className="home-landing">
            <div className="home-hero">
              <h1>Every tool you need to<br />work with PDFs</h1>
              <p>Combine, split, and convert PDFs with ease. 100% free and<br className="desktop-break" /> browser-based.</p>
              <button className="button-primary home-open-pdf" onClick={() => inputRef.current?.click()}>
                <FileUp size={17} /> Open PDF
              </button>
            </div>
            <div className="home-tool-grid">
              {homeTools.map(({ name, description, icon: Icon, color, tool }) => (
                <button className="home-tool-card" key={name} onClick={() => tool ? setActiveTool(tool) : onNavigate("PDF Tools")}>
                  <span className={`home-tool-icon ${color}`}><Icon size={17} /></span>
                  <strong>{name}</strong>
                  <span>{description}</span>
                  {!tool && <small>Explore tools</small>}
                </button>
              ))}
            </div>
            <footer className="home-simple-footer" id="home-footer">
              <div className="home-footer-card">
                <div className="home-simple-footer-main">
                  <div className="home-simple-footer-brand">
                    <Brand />
                    <p>Simple tools for getting more from your PDFs.</p>
                  </div>
                  <nav className="home-simple-footer-links" aria-label="Quick links">
                    <strong>Quick links</strong>
                    <button onClick={() => inputRef.current?.click()}>Open a PDF</button>
                    <button onClick={() => onNavigate("PDF Tools")}>All PDF tools</button>
                    <button onClick={() => onNavigate("Home")}>Home</button>
                  </nav>
                  <nav className="home-simple-footer-links" aria-label="Popular tools">
                    <strong>Popular tools</strong>
                    <button onClick={() => setActiveTool("merge")}>Merge PDFs</button>
                    <button onClick={() => setActiveTool("compress")}>Compress PDF</button>
                    <button onClick={() => setActiveTool("word")}>PDF to Word</button>
                  </nav>
                  <div className="home-simple-footer-private">
                    <ShieldCheck size={19} />
                    <span><strong>Your files stay on your device</strong><small>Free to use · No account needed</small></span>
                  </div>
                </div>
                <div className="home-simple-footer-bottom">
                  <span>© {new Date().getFullYear()} PDFly. All rights reserved.</span>
                  <span>Read, organize, and convert with clarity.</span>
                </div>
                <div className="home-footer-wordmark" aria-hidden="true">PDFLY</div>
              </div>
            </footer>
          </section>
        )}
        <section className="welcome-row" hidden={active === "PDF Tools" || active === "Home"}>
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
        </section>
        <section className="free-tools-section" hidden={active === "PDF Tools" || active === "Home"}>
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
        <section className="documents-section" hidden={active === "PDF Tools" || active === "Home"}>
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
        <footer className="dashboard-footer" hidden={active === "PDF Tools" || active === "Home"}>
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
