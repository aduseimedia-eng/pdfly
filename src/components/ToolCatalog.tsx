import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Code2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileType2,
  Files,
  Grid2X2,
  Image,
  LockKeyhole,
  PenLine,
  RotateCw,
  QrCode,
  ScanLine,
  Search,
  ShieldCheck,
  Signature,
  Sparkles,
  Stamp,
  Table2,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { PdfTool } from "./PdfTools";

type Category =
  | "Organize PDF"
  | "Convert from PDF"
  | "Convert to PDF"
  | "Edit PDF"
  | "Other tools";
type ToolEntry = {
  id: string;
  name: string;
  description: string;
  category: Category;
  icon: LucideIcon;
  available?: PdfTool;
};

const categories = [
  "All tools",
  "Organize PDF",
  "Convert from PDF",
  "Convert to PDF",
  "Edit PDF",
  "Other tools",
] as const;

const tools: ToolEntry[] = [
  {
    id: "merge",
    name: "Merge PDF",
    description: "Combine PDFs in the order you want.",
    category: "Organize PDF",
    icon: Files,
    available: "merge",
  },
  {
    id: "split",
    name: "Split PDF",
    description: "Separate selected pages into independent PDF files.",
    category: "Organize PDF",
    icon: Grid2X2,
    available: "split",
  },
  {
    id: "compress",
    name: "Compress PDF",
    description: "Losslessly optimize PDF streams while preserving page content.",
    category: "Organize PDF",
    icon: FileText,
    available: "compress",
  },
  {
    id: "pdf-word",
    name: "PDF to Word",
    description: "Preserve page visuals and create a separate editable text copy.",
    category: "Convert from PDF",
    icon: FileType2,
    available: "word",
  },
  {
    id: "pdf-powerpoint",
    name: "PDF to PowerPoint",
    description: "Turn PDF pages into image-based PowerPoint slides.",
    category: "Convert from PDF",
    icon: FileType2,
    available: "pdf-pptx",
  },
  {
    id: "pdf-excel",
    name: "PDF to Excel",
    description: "Detect text rows and column spacing for an Excel-ready CSV.",
    category: "Convert from PDF",
    icon: FileSpreadsheet,
    available: "pdf-excel",
  },
  {
    id: "word-pdf",
    name: "Word to PDF",
    description: "Prepare a DOCX document for saving as a PDF.",
    category: "Convert to PDF",
    icon: FileText,
    available: "word-pdf",
  },
  {
    id: "powerpoint-pdf",
    name: "PowerPoint to PDF",
    description: "Prepare a PPTX presentation for saving as a PDF.",
    category: "Convert to PDF",
    icon: FileType2,
    available: "powerpoint-pdf",
  },
  {
    id: "excel-pdf",
    name: "Excel to PDF",
    description: "Prepare an XLSX spreadsheet for saving as a PDF.",
    category: "Convert to PDF",
    icon: Table2,
    available: "excel-pdf",
  },
  {
    id: "edit",
    name: "Edit PDF",
    description: "Place a text label on each page.",
    category: "Edit PDF",
    icon: PenLine,
    available: "edit",
  },
  {
    id: "pdf-jpg",
    name: "PDF to JPG",
    description: "Convert PDF pages to images or extract embedded images.",
    category: "Convert from PDF",
    icon: FileImage,
    available: "pdf-jpg",
  },
  {
    id: "pdf-png",
    name: "PDF to PNG",
    description: "Export each PDF page as a high-resolution PNG image.",
    category: "Convert from PDF",
    icon: FileImage,
    available: "pdf-png",
  },
  {
    id: "pdf-qr",
    name: "PDF to QR Code",
    description: "Create a scannable QR code from a shareable PDF link.",
    category: "Other tools",
    icon: QrCode,
    available: "pdf-qr",
  },
  {
    id: "jpg-pdf",
    name: "JPG to PDF",
    description: "Create a PDF from images and set their order.",
    category: "Convert to PDF",
    icon: Image,
    available: "jpg-pdf",
  },
  {
    id: "sign",
    name: "Sign PDF",
    description: "Add your signature to a PDF document.",
    category: "Edit PDF",
    icon: Signature,
    available: "sign",
  },
  {
    id: "watermark",
    name: "Watermark",
    description: "Stamp text or an image over PDF pages.",
    category: "Edit PDF",
    icon: Stamp,
    available: "watermark",
  },
  {
    id: "rotate",
    name: "Rotate PDF",
    description: "Rotate pages in one or more PDF files.",
    category: "Organize PDF",
    icon: RotateCw,
    available: "rotate",
  },
  {
    id: "html-pdf",
    name: "HTML to PDF",
    description: "Convert HTML content into a PDF document.",
    category: "Convert to PDF",
    icon: Code2,
    available: "html-pdf",
  },
  {
    id: "unlock",
    name: "Unlock PDF",
    description:
      "Remove password security from a PDF you are allowed to access.",
    category: "Other tools",
    icon: LockKeyhole,
    available: "unlock",
  },
  {
    id: "protect",
    name: "Protect PDF",
    description: "Encrypt a PDF with a password.",
    category: "Other tools",
    icon: ShieldCheck,
    available: "protect",
  },
  {
    id: "organize",
    name: "Organize PDF",
    description: "Add PDFs, rearrange pages, remove pages, and preview the result.",
    category: "Organize PDF",
    icon: Grid2X2,
    available: "organize",
  },
  {
    id: "pdf-a",
    name: "PDF to PDF/A",
    description: "Prepare documents for long-term archiving.",
    category: "Other tools",
    icon: FileText,
  },
  {
    id: "repair",
    name: "Repair PDF",
    description: "Try to recover pages from a damaged PDF.",
    category: "Other tools",
    icon: Wrench,
    available: "repair",
  },
  {
    id: "page-numbers",
    name: "Page numbers",
    description: "Add page numbers with adjustable placement and style.",
    category: "Edit PDF",
    icon: Table2,
    available: "page-numbers",
  },
  {
    id: "scan",
    name: "Scan to PDF",
    description: "Capture document pages with a device camera.",
    category: "Other tools",
    icon: ScanLine,
    available: "scan",
  },
  {
    id: "ocr",
    name: "OCR PDF",
    description: "Make scanned pages searchable and selectable.",
    category: "Other tools",
    icon: ScanLine,
    available: "ocr",
  },
  {
    id: "compare",
    name: "Compare PDF",
    description: "Compare two versions and spot their differences.",
    category: "Other tools",
    icon: Sparkles,
    available: "compare",
  },
];

type Props = { onSelect: (tool: PdfTool) => void };

export default function ToolCatalog({ onSelect }: Props) {
  const [category, setCategory] =
    useState<(typeof categories)[number]>("All tools");
  const [query, setQuery] = useState("");
  const shown = useMemo(
    () =>
      tools.filter((tool) => {
        const matchesCategory =
          category === "All tools" || tool.category === category;
        const matchesQuery = `${tool.name} ${tool.description}`
          .toLowerCase()
          .includes(query.toLowerCase());
        return matchesCategory && matchesQuery;
      }),
    [category, query],
  );

  return (
    <section className="tool-catalog">
      <div className="tool-catalog-heading">
        <div>
          <div className="section-eyebrow">FREE PDF TOOLS · NO ACCOUNT</div>
          <h2>Everything you need for your PDFs</h2>
          <p>Choose a tool. Your files are processed on your device.</p>
        </div>
        <label className="tool-catalog-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a tool..."
          />
        </label>
      </div>
      <div className="tool-category-list" aria-label="Filter tools by category">
        {categories.map((item) => (
          <button
            key={item}
            className={category === item ? "selected" : ""}
            onClick={() => setCategory(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="catalog-count">
        {shown.length} {shown.length === 1 ? "tool" : "tools"}
      </div>
      {shown.length ? (
        <div className="tool-catalog-grid">
          {shown.map(({ id, name, description, icon: Icon, available }) => (
            <article
              className={`catalog-tool-card ${available ? "tool-ready" : "tool-planned"}`}
              key={id}
            >
              <span className="catalog-tool-icon">
                <Icon size={19} />
              </span>
              <div className="catalog-tool-copy">
                <h3>{name}</h3>
                <p>{description}</p>
              </div>
              {available ? (
                <button
                  className="catalog-tool-action"
                  onClick={() => onSelect(available)}
                  aria-label={`Open ${name}`}
                >
                  <ArrowUpRight size={17} />
                </button>
              ) : (
                <span className="tool-status">Planned</span>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Search size={21} />
          <strong>No tools match that search</strong>
          <span>Try another name or category.</span>
        </div>
      )}
      <p className="catalog-footnote">
        PDF to Word rebuilds selectable text and keeps scanned pages as images.
        PDF to Excel estimates rows and columns from text spacing.
      </p>
    </section>
  );
}
