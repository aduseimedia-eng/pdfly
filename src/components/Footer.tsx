import { ArrowUpRight, ShieldCheck } from "lucide-react";
import Brand from "./Brand";
import type { NavigationItem } from "../types";
import type { PdfTool } from "./PdfTools";

type Props = {
  onNavigate: (item: NavigationItem) => void;
  onOpenFile: () => void;
  onOpenTool: (tool: PdfTool) => void;
};

export default function Footer({ onNavigate, onOpenFile, onOpenTool }: Props) {
  const navigate = (page: NavigationItem) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="site-footer" id="home-footer">
      <div className="site-footer-inner">
        <div className="site-footer-main">
          <div className="site-footer-intro">
            <Brand />
            <p>A little more clarity for all your PDF work.</p>
            <div className="site-footer-privacy">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>Files are processed on your device.</span>
            </div>
          </div>
          <nav className="site-footer-links" aria-label="Explore PDFly">
            <h2>Explore</h2>
            <button onClick={() => navigate("Home")}>Home</button>
            <button onClick={onOpenFile}>Open a PDF</button>
            <button onClick={() => navigate("PDF Tools")}>All PDF tools</button>
          </nav>
          <nav className="site-footer-links" aria-label="Popular PDF tools">
            <h2>Popular tools</h2>
            <button onClick={() => onOpenTool("merge")}>Merge PDF</button>
            <button onClick={() => onOpenTool("compress")}>Compress PDF</button>
            <button onClick={() => onOpenTool("word")}>PDF to Word</button>
            <button onClick={() => onOpenTool("pdf-excel")}>PDF to Excel</button>
          </nav>
          <div className="site-footer-maker">
            <h2>Made with care</h2>
            <p>Designed and developed by</p>
            <a href="https://aduseimedia.codes" target="_blank" rel="noopener noreferrer">
              Adusei Kenneth <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <span>aduseimedia.codes</span>
          </div>
        </div>
        <div className="site-footer-bottom">
          <span>© {new Date().getFullYear()} PDFly. All rights reserved.</span>
          <span>Created by <a href="https://aduseimedia.codes" target="_blank" rel="noopener noreferrer">Adusei Kenneth</a></span>
        </div>
        <div className="site-footer-wordmark" aria-hidden="true">PDFLY</div>
      </div>
    </footer>
  );
}
