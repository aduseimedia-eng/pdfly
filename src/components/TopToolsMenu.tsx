import { useState } from "react";
import {
  ArrowUpRight,
  Combine,
  Files,
  FileType2,
  Signature,
  Trash2,
  Wrench,
} from "lucide-react";
import type { PdfTool } from "./PdfTools";

type Props = {
  onOpenTool: (tool: PdfTool) => void;
  onBrowseAll: () => void;
  reader?: boolean;
};

export default function TopToolsMenu({
  onOpenTool,
  onBrowseAll,
  reader = false,
}: Props) {
  const [open, setOpen] = useState(false);

  const chooseTool = (tool: PdfTool) => {
    setOpen(false);
    onOpenTool(tool);
  };

  return (
    <div
      className={`top-tools-menu ${reader ? "reader-tools-menu" : ""} ${open ? "menu-open" : ""}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <button
        className={reader ? "reader-tools-link" : "top-nav-tool"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Wrench size={15} />
        <span>PDF Tools</span>
      </button>
      <div className="top-tools-dropdown" role="menu" aria-label="PDF tools">
        <div className="top-tools-dropdown-title">FREE PDF TOOLS</div>
        <button role="menuitem" onClick={() => chooseTool("merge")}>
          <Combine size={16} />
          <span>Merge PDF</span>
        </button>
        <button role="menuitem" onClick={() => chooseTool("word")}>
          <FileType2 size={16} />
          <span>PDF to Word</span>
        </button>
        <button role="menuitem" onClick={() => chooseTool("sign")}>
          <Signature size={16} />
          <span>Sign PDF</span>
        </button>
        <button role="menuitem" onClick={() => chooseTool("remove")}>
          <Trash2 size={16} />
          <span>Remove page</span>
        </button>
        <button role="menuitem" onClick={() => chooseTool("organize")}>
          <Files size={16} />
          <span>Organize PDF</span>
        </button>
        <button
          className="browse-tools-link"
          role="menuitem"
          onClick={() => {
            setOpen(false);
            onBrowseAll();
          }}
        >
          Browse all PDF tools <ArrowUpRight size={14} />
        </button>
      </div>
    </div>
  );
}
