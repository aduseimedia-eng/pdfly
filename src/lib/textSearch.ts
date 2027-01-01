import type { TextContent } from "pdfjs-dist/types/src/display/api";

export type TextMatch = { page: number; start: number; end: number };

// PDF.js may split words across text items; preserve those boundaries without
// inventing spaces, while treating a line break as a searchable space.
export function pageText(content: TextContent): string {
  return content.items.map((item) => "str" in item ? item.str + (item.hasEOL ? " " : "") : "").join("");
}

export function findTextMatches(text: string, query: string, page: number): TextMatch[] {
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return [];
  return Array.from(text.matchAll(new RegExp(escaped, "giu")), (match) => ({
    page, start: match.index!, end: match.index! + match[0].length,
  }));
}
