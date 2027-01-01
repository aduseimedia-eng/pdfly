import { strFromU8, unzipSync } from "fflate";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;");

export async function convertExcelToHtml(file: File): Promise<string> {
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const readXml = (path: string) => {
    const bytes = archive[path];
    if (!bytes) return null;
    const result = new DOMParser().parseFromString(strFromU8(bytes), "application/xml");
    if (result.querySelector("parsererror")) throw new Error(`The workbook contains invalid XML (${path}).`);
    return result;
  };
  const workbook = readXml("xl/workbook.xml");
  const relationships = readXml("xl/_rels/workbook.xml.rels");
  if (!workbook || !relationships) throw new Error("This workbook does not contain readable sheets.");
  const relTargets = new Map<string, string>();
  relationships.querySelectorAll("Relationship").forEach((item) => {
    relTargets.set(item.getAttribute("Id") ?? "", item.getAttribute("Target") ?? "");
  });
  const shared = readXml("xl/sharedStrings.xml");
  const strings = shared
    ? Array.from(shared.querySelectorAll("si")).map((item) =>
        Array.from(item.querySelectorAll("t")).map((part) => part.textContent ?? "").join(""),
      )
    : [];
  const styles = readXml("xl/styles.xml");
  const customFormats = new Map(Array.from(styles?.querySelectorAll("numFmts > numFmt") ?? []).map((format) => [Number(format.getAttribute("numFmtId")), format.getAttribute("formatCode") ?? ""]));
  const dateStyles = Array.from(styles?.querySelectorAll("cellXfs > xf") ?? []).map((style) => {
    const id = Number(style.getAttribute("numFmtId") ?? 0);
    const code = (customFormats.get(id) ?? "").replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "");
    return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[ymdhis]/i.test(code);
  });
  const date1904 = ["1", "true"].includes(workbook.querySelector("workbookPr")?.getAttribute("date1904") ?? "");
  const sheets = Array.from(workbook.querySelectorAll("sheet"));
  if (!sheets.length) throw new Error("This workbook has no worksheets.");
  const content = sheets.map((sheet) => {
    const id = sheet.getAttribute("r:id") ?? sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? "";
    const target = relTargets.get(id);
    if (!target) return "";
    const path = target.startsWith("/") ? target.slice(1) : new URL(target, "https://pdfly.invalid/xl/").pathname.slice(1);
    const sheetXml = readXml(path);
    if (!sheetXml) throw new Error(`Could not read worksheet ${sheet.getAttribute("name") ?? "Sheet"}.`);
    const coordinates = (reference: string) => {
      const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(reference);
      if (!match || Number(match[2]) < 1) throw new Error(`Invalid worksheet cell reference: ${reference}`);
      const column = [...match[1].toUpperCase()].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0);
      return { row: Number(match[2]), column };
    };
    const cells = new Map<string, string>();
    let maxRow = 0;
    let maxColumn = 0;
    for (const cell of Array.from(sheetXml.querySelectorAll("sheetData > row > c"))) {
      const { row, column } = coordinates(cell.getAttribute("r") ?? "");
      maxRow = Math.max(maxRow, row); maxColumn = Math.max(maxColumn, column);
      const type = cell.getAttribute("t");
      const raw = cell.querySelector("v")?.textContent ?? "";
      let value = type === "s" ? (raw ? strings[Number(raw)] ?? "" : "") : type === "inlineStr"
        ? Array.from(cell.querySelectorAll("t")).map((part) => part.textContent ?? "").join("")
        : type === "b" ? (raw === "1" ? "TRUE" : "FALSE") : raw;
      if ((!type || type === "n") && raw && dateStyles[Number(cell.getAttribute("s") ?? 0)] && Number.isFinite(Number(raw))) {
        const serial = Number(raw);
        const day = date1904 ? Date.UTC(1904, 0, 1) + serial * 86400000 : Date.UTC(1899, 11, 31) + (serial >= 60 ? serial - 1 : serial) * 86400000;
        const date = new Date(day);
        if (Number.isFinite(date.getTime())) value = date.toISOString().replace("T", " ").replace(/\.000Z$/, "").replace(/ 00:00:00$/, "");
      }
      if (cell.querySelector("f") && !raw) value = "[Formula result unavailable]";
      cells.set(`${row}:${column}`, value);
    }
    const merges = new Map<string, { rows: number; columns: number }>();
    const covered = new Set<string>();
    for (const merge of Array.from(sheetXml.querySelectorAll("mergeCells > mergeCell"))) {
      const [first, last] = (merge.getAttribute("ref") ?? "").split(":");
      const start = coordinates(first); const end = coordinates(last ?? first);
      if (end.row > 10000 || end.column > 256 || end.row * end.column > 500000 || end.row < start.row || end.column < start.column) throw new Error("This sheet is too large to prepare for printing.");
      maxRow = Math.max(maxRow, end.row); maxColumn = Math.max(maxColumn, end.column);
      merges.set(`${start.row}:${start.column}`, { rows: end.row - start.row + 1, columns: end.column - start.column + 1 });
      for (let row = start.row; row <= end.row; row++) for (let column = start.column; column <= end.column; column++) if (row !== start.row || column !== start.column) covered.add(`${row}:${column}`);
    }
    if (maxRow > 10000 || maxColumn > 256 || maxRow * maxColumn > 500000) throw new Error("This sheet is too large to prepare for printing.");
    const rows = Array.from({ length: maxRow }, (_, index) => {
      const row = index + 1;
      const output: string[] = [];
      for (let column = 1; column <= maxColumn; column++) {
        const key = `${row}:${column}`;
        if (covered.has(key)) continue;
        const merge = merges.get(key);
        output.push(`<td${merge ? ` rowspan="${merge.rows}" colspan="${merge.columns}"` : ""}>${escapeHtml(cells.get(key) ?? "")}</td>`);
      }
      return `<tr>${output.join("")}</tr>`;
    });
    return `<section class="sheet"><h2>${escapeHtml(sheet.getAttribute("name") ?? "Sheet")}</h2><table>${rows.join("")}</table></section>`;
  });
  return content.join("");
}

