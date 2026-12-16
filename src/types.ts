export type PdfDocument = {
  id: string;
  name: string;
  size: string;
  opened: string;
  pages: number;
  kind: "report" | "notes" | "guide" | "proposal";
  color: string;
  starred: boolean;
  file?: File;
};

export type NavigationItem =
  | "Home"
  | "Recent"
  | "Starred"
  | "All Documents"
  | "PDF Tools";
export type AnnotationTool =
  "Select" | "Highlight" | "Underline" | "Draw" | "Text note";
