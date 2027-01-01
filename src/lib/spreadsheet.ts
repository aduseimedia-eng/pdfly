import { strToU8, zipSync } from "fflate";

export type PositionedText = { text: string; x: number; y: number; width: number; fontSize: number };
export type SpreadsheetPage = { rows: string[][] };

// Group nearby text into lines and cells, then align cells with column anchors
// detected across the whole page. This is an estimate, not table recognition.
export function extractPageRows(items: PositionedText[]): string[][] {
  const sorted = [...items].filter((item) => item.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: { y: number; size: number; items: PositionedText[] }[] = [];
  for (const item of sorted) {
    const line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= Math.max(2.5, Math.min(candidate.size, item.fontSize) * 0.4));
    if (line) line.items.push(item);
    else lines.push({ y: item.y, size: item.fontSize, items: [item] });
  }
  const rows = lines.sort((a, b) => a.y - b.y).map((line) => {
    const cells: { x: number; end: number; text: string; size: number }[] = [];
    for (const item of line.items.sort((a, b) => a.x - b.x)) {
      const previous = cells[cells.length - 1];
      if (previous && item.x - previous.end <= Math.max(12, item.fontSize * 1.3)) {
        const separator = previous.text.endsWith(" ") || item.text.startsWith(" ") || item.x - previous.end < 1 ? "" : " ";
        previous.text += separator + item.text;
        previous.end = Math.max(previous.end, item.x + item.width);
      } else cells.push({ x: item.x, end: item.x + item.width, text: item.text, size: item.fontSize });
    }
    return cells;
  });
  const anchors: number[] = [];
  for (const cell of rows.flat().sort((a, b) => a.x - b.x)) {
    if (!anchors.some((anchor) => Math.abs(anchor - cell.x) <= Math.max(12, cell.size))) anchors.push(cell.x);
  }
  return rows.map((cells) => {
    const row = Array<string>(anchors.length).fill("");
    for (const cell of cells) {
      const column = anchors.reduce((best, anchor, index) => Math.abs(anchor - cell.x) < Math.abs(anchors[best] - cell.x) ? index : best, 0);
      row[column] = row[column] ? `${row[column]} ${cell.text.trim()}` : cell.text.trim();
    }
    return row;
  });
}

export function columnName(index: number): string {
  let value = index + 1;
  let name = "";
  while (value > 0) { value--; name = String.fromCharCode(65 + value % 26) + name; value = Math.floor(value / 26); }
  return name;
}

function xml(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Only infer unambiguous plain decimals. Keep identifiers, long numbers and
// anything that could be interpreted as a formula as literal text.
function decimalPlaces(value: string): number | null {
  if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) || /^-0(?:\.0+)?$/.test(value)) return null;
  const decimals = value.split(".")[1]?.length ?? 0;
  const significant = value.replace(/[-.]/g, "").replace(/^0+/, "").length;
  return decimals <= 12 && significant <= 15 && Number.isFinite(Number(value)) ? decimals : null;
}

export function createWorkbook(pages: SpreadsheetPage[]): Uint8Array {
  if (!pages.length) throw new Error("No pages to export.");
  const files: Record<string, Uint8Array> = {};
  const add = (path: string, text: string) => { files[path] = strToU8(text); };
  const types = pages.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  add("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${types}</Types>`);
  add("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  add("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${pages.map((_, i) => `<sheet name="Page ${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  add("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${pages.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${pages.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  const formats = Array.from({ length: 12 }, (_, index) => `<numFmt numFmtId="${164 + index}" formatCode="0.${"0".repeat(index + 1)}"/>`).join("");
  const decimalStyles = Array.from({ length: 12 }, (_, index) => `<xf numFmtId="${164 + index}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join("");
  add("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="12">${formats}</numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="13"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${decimalStyles}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  pages.forEach((page, i) => {
    const rows = page.rows.map((cells, row) => `<row r="${row + 1}">${cells.map((value, col) => {
      if (!value) return "";
      const reference = `${columnName(col)}${row + 1}`;
      const decimals = decimalPlaces(value);
      return decimals === null
        ? `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`
        : `<c r="${reference}"${decimals ? ` s="${decimals}"` : ""}><v>${value}</v></c>`;
    }).join("")}</row>`).join("");
    add(`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`);
  });
  return zipSync(files, { level: 6 });
}
