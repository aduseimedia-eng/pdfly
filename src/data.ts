import type { PdfDocument } from "./types";

export const documents: PdfDocument[] = [
  {
    id: "annual",
    name: "2024 Annual Report.pdf",
    size: "4.8 MB",
    opened: "Just now",
    pages: 48,
    kind: "report",
    color: "lavender",
    starred: true,
  },
  {
    id: "design",
    name: "Design Systems Handbook.pdf",
    size: "12.2 MB",
    opened: "2 hours ago",
    pages: 126,
    kind: "guide",
    color: "peach",
    starred: false,
  },
  {
    id: "research",
    name: "User Research Findings.pdf",
    size: "2.1 MB",
    opened: "Yesterday",
    pages: 32,
    kind: "notes",
    color: "mint",
    starred: false,
  },
  {
    id: "proposal",
    name: "Q3 Strategy Proposal.pdf",
    size: "6.4 MB",
    opened: "Oct 22, 2024",
    pages: 18,
    kind: "proposal",
    color: "blue",
    starred: true,
  },
];
