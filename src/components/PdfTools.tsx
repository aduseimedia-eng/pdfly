import { useEffect, useRef, useState, type PointerEvent } from "react";
import { zipSync } from "fflate";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Combine,
  Download,
  FileType2,
  FileUp,
  Files,
  GitCompareArrows,
  PenLine,
  LoaderCircle,
  Hash,
  House,
  Image,
  LockKeyhole,
  RotateCw,
  QrCode,
  ShieldCheck,
  Signature,
  Stamp,
  Trash2,
  X,
} from "lucide-react";
import {
  convertPdfToWord,
  compressPdf,
  convertPdfToPowerPoint,
  protectPdf,
  unlockPdf,
  convertWordToHtml,
  convertPowerPointToHtml,
  convertExcelToHtml,
  createSearchableOcrPdf,
  downloadBlob,
  mergePdfFiles,
  convertPdfToJpg,
  convertPdfToPng,
  convertPdfToExcel,
  comparePdfFiles,
  type CompressionLevel,
  addTextToPdf,
  imagesToPdf,
  numberPdfPages,
  organizePdfPages,
  repairPdf,
  removePdfPage,
  rotatePdf,
  signPdf,
  watermarkPdf,
} from "../lib/pdfTools";
import WordPdfPreview from "./WordPdfPreview";
import SignPlacementPreview, { type SignatureImage, type SignaturePosition } from "./SignPlacementPreview";
import SplitPageSelector from "./SplitPageSelector";
import { splitSelectedPages } from "../lib/splitPdf";

async function downloadImages(outputs: Array<{ blob: Blob; filename: string }>, sourceName: string, format: string) {
  if (outputs.length === 1) { downloadBlob(outputs[0].blob, outputs[0].filename); return; }
  const files: Record<string, Uint8Array> = {};
  for (const output of outputs) files[output.filename] = new Uint8Array(await output.blob.arrayBuffer());
  const archive = zipSync(files, { level: 0 });
  const name = sourceName.replace(/\.pdf$/i, "") || "document";
  downloadBlob(new Blob([archive.buffer as ArrayBuffer], { type: "application/zip" }), `${name}-${format}-pages.zip`);
}

async function printWhenReady(printWindow: Window) {
  const images = Array.from(printWindow.document.images).map((image) => image.complete ? Promise.resolve() : new Promise<void>((resolve) => {
    image.addEventListener("load", () => resolve(), { once: true });
    image.addEventListener("error", () => resolve(), { once: true });
  }));
  await Promise.race([
    Promise.all([...images, printWindow.document.fonts.ready]),
    new Promise<void>((resolve) => window.setTimeout(resolve, 8000)),
  ]);
  if (printWindow.closed) throw new Error("The print preview was closed before it was ready.");
  printWindow.focus();
  printWindow.print();
}

export type PdfTool =
  | "merge"
  | "word"
  | "sign"
  | "remove"
  | "organize"
  | "split"
  | "rotate"
  | "watermark"
  | "page-numbers"
  | "pdf-jpg"
  | "pdf-png"
  | "pdf-qr"
  | "jpg-pdf"
  | "repair"
  | "edit"
  | "pdf-excel"
  | "compare"
  | "scan"
  | "html-pdf"
  | "compress"
  | "pdf-pptx"
  | "protect"
  | "unlock"
  | "word-pdf"
  | "powerpoint-pdf"
  | "excel-pdf"
  | "ocr";

type ArrangedPage = { id: string; file: File; pageNumber: number };

const formatFileSize = (size: number) =>
  size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`;

type Props = {
  tool: PdfTool;
  onClose: () => void;
  onHome: () => void;
  initialFile?: File;
  initialPage?: number;
};

export default function PdfTools({
  tool,
  onClose,
  onHome,
  initialFile,
  initialPage = 1,
}: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [arrangedPages, setArrangedPages] = useState<ArrangedPage[]>([]);
  const [draggedPage, setDraggedPage] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const [splitSelection, setSplitSelection] = useState<number[]>([]);
  const [splitMode, setSplitMode] = useState<"combined" | "separate">("combined");
  const [splitProgress, setSplitProgress] = useState("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [signatureMode, setSignatureMode] = useState<"draw" | "type">("draw");
  const [signatureText, setSignatureText] = useState("");
  const [signatureDrawn, setSignatureDrawn] = useState(false);
  const [signatureImage, setSignatureImage] = useState<SignatureImage | null>(null);
  const [signaturePosition, setSignaturePosition] = useState<SignaturePosition | null>(null);
  const [watermarkText, setWatermarkText] = useState("CONFIDENTIAL");
  const [rotationDegrees, setRotationDegrees] = useState(90);
  const [editText, setEditText] = useState("");
  const [resultMessage, setResultMessage] = useState("");
  const [htmlContent, setHtmlContent] = useState("<h1>My PDF</h1>\n<p>Start writing your document here.</p>");
  const [userPassword, setUserPassword] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [ocrProgress, setOcrProgress] = useState("");
  const [wordProgress, setWordProgress] = useState("");
  const [presentationProgress, setPresentationProgress] = useState("");
  const [ocrPresentationPages, setOcrPresentationPages] = useState(false);
  const [spreadsheetProgress, setSpreadsheetProgress] = useState("");
  const [preserveWordVisuals, setPreserveWordVisuals] = useState(false);
  const [wordDownload, setWordDownload] = useState<{ blob: Blob; filename: string } | null>(null);
  const [compressionProgress, setCompressionProgress] = useState("");
  const [compressionLevel, setCompressionLevel] = useState<CompressionLevel>("clear");
  const [qrUrl, setQrUrl] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [pageNumber, setPageNumber] = useState(initialPage);
  const [preview, setPreview] = useState<{
    blob: Blob;
    filename: string;
    url: string;
    download?: { blob: Blob; filename: string };
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const signatureRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const isExtension = globalThis.location.protocol === "chrome-extension:";
  const isMerge = tool === "merge";
  const isSign = tool === "sign";
  const isRemove = tool === "remove";
  const isOrganize = tool === "organize";
  const isWord = tool === "word";
  const isImageToPdf = tool === "jpg-pdf" || tool === "scan";
  const isScan = tool === "scan";
  const isHtmlToPdf = tool === "html-pdf";
  const isCompress = tool === "compress";
  const isPdfToPptx = tool === "pdf-pptx";
  const isProtect = tool === "protect";
  const isUnlock = tool === "unlock";
  const isWordPdf = tool === "word-pdf";
  const isPowerPointPdf = tool === "powerpoint-pdf";
  const isExcelPdf = tool === "excel-pdf";
  const isOfficeToPdf = isWordPdf || isPowerPointPdf || isExcelPdf;
  const isOcr = tool === "ocr";
  const isSplit = tool === "split";
  const isRotate = tool === "rotate";
  const isWatermark = tool === "watermark";
  const isPageNumbers = tool === "page-numbers";
  const isPdfToJpg = tool === "pdf-jpg";
  const isPdfToPng = tool === "pdf-png";
  const isPdfToQr = tool === "pdf-qr";
  const isRepair = tool === "repair";
  const isEdit = tool === "edit";
  const isPdfToExcel = tool === "pdf-excel";
  const isCompare = tool === "compare";

  const appendOrganizeFiles = async (pdfs: File[], replace = false) => {
    setWorking(true);
    setError("");
    try {
      const { PDFDocument } = await import("pdf-lib");
      const pages: ArrangedPage[] = [];
      for (const file of pdfs) {
        const pdf = await PDFDocument.load(await file.arrayBuffer());
        for (let index = 0; index < pdf.getPageCount(); index += 1) {
          pages.push({
            id: crypto.randomUUID(),
            file,
            pageNumber: index + 1,
          });
        }
      }
      setFiles((current) => (replace ? pdfs : [...current, ...pdfs]));
      setArrangedPages((current) =>
        replace ? pages : [...current, ...pages],
      );
      setComplete(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not read the selected PDF pages.",
      );
    } finally {
      setWorking(false);
    }
  };

  useEffect(() => {
    if (initialFile) {
      if (isOrganize) {
        void appendOrganizeFiles([initialFile], true);
      } else {
        setFiles([initialFile]);
      }
    }
    setPageNumber(initialPage);
  }, [initialFile, initialPage, isOrganize]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  const cropSignature = (canvas: HTMLCanvasElement): SignatureImage | null => {
    const context = canvas.getContext("2d");
    if (!context) return null;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      if (pixels[(y * canvas.width + x) * 4 + 3] > 0) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
    }
    if (right < left || bottom < top) return null;
    const result = document.createElement("canvas");
    result.width = right - left + 1; result.height = bottom - top + 1;
    result.getContext("2d")?.drawImage(canvas, left, top, result.width, result.height, 0, 0, result.width, result.height);
    return { url: result.toDataURL("image/png"), width: result.width, height: result.height };
  };

  useEffect(() => {
    setSignaturePosition(null);
    if (signatureMode !== "type" || !signatureText.trim()) { setSignatureImage(null); return; }
    const canvas = document.createElement("canvas");
    canvas.width = 1400; canvas.height = 180;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#282536";
    context.font = "italic 100px Georgia, serif";
    context.textBaseline = "middle";
    context.fillText(signatureText.trim(), 12, 90, canvas.width - 24);
    setSignatureImage(cropSignature(canvas));
  }, [signatureMode, signatureText]);

  const getSignaturePoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = signatureRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDrawing = (event: PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const canvas = signatureRef.current;
    const point = getSignaturePoint(event);
    const context = canvas?.getContext("2d");
    if (!canvas || !point || !context) return;
    canvas.setPointerCapture(event.pointerId);
    context.strokeStyle = "#282536";
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(point.x, point.y);
    drawingRef.current = true;
  };

  const drawSignature = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const point = getSignaturePoint(event);
    const context = signatureRef.current?.getContext("2d");
    if (!point || !context) return;
    context.lineTo(point.x, point.y);
    context.stroke();
    setSignatureDrawn(true);
  };

  const stopDrawing = () => {
    if (drawingRef.current && signatureRef.current) { setSignatureImage(cropSignature(signatureRef.current)); setSignaturePosition(null); }
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = signatureRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureDrawn(false);
    setSignatureImage(null);
    setSignaturePosition(null);
  };

  const addFiles = (selected: FileList | null) => {
    if (!selected || ((isWord || isSplit || isSign) && working)) return;
    setError("");
    setComplete(false);
    if (isWord) setWordDownload(null);
    const accepted = Array.from(selected).filter((file) => {
      if (isImageToPdf) {
        return file.type === "image/jpeg" || file.type === "image/png" || /\.(jpe?g|png)$/i.test(file.name);
      }
      if (isWordPdf) return /\.docx$/i.test(file.name);
      if (isPowerPointPdf) return /\.pptx$/i.test(file.name);
      if (isExcelPdf) return /\.xlsx$/i.test(file.name);
      return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    });
    if (!accepted.length) {
      setError(isImageToPdf ? "Choose JPG or PNG images to continue." : isOfficeToPdf ? "Choose a supported Office file to continue." : "Choose a PDF file to continue.");
      return;
    }
    if (isImageToPdf) {
      setFiles((current) => [...current, ...accepted]);
      return;
    }
    if (isOrganize) {
      void appendOrganizeFiles(accepted);
      return;
    }
    if (isSplit) setSplitSelection([]);
    if (isSign) { setSignaturePosition(null); setPageNumber(1); }
    setFiles((current) => (isMerge || isCompare ? [...current, ...accepted] : [accepted[0]]));
  };

  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= arrangedPages.length) return;
    setArrangedPages((current) => {
      const next = [...current];
      const [page] = next.splice(from, 1);
      next.splice(to, 0, page);
      return next;
    });
  };

  const moveFile = (index: number, direction: -1 | 1) => {
    setFiles((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const runTool = async () => {
    if (
      (!files.length && !isHtmlToPdf && !isPdfToQr) ||
      (isMerge && files.length < 2) ||
      (isCompare && files.length < 2) ||
      (isOrganize && !arrangedPages.length) ||
      (isSplit && !splitSelection.length) ||
      (isEdit && !editText.trim()) ||
      (isProtect && (userPassword.trim().length < 8 || ownerPassword.trim().length < 8)) ||
      (isUnlock && !userPassword.trim()) ||
      (isSign && signatureMode === "type" && !signatureText.trim()) ||
      (isSign && signatureMode === "draw" && !signatureDrawn) ||
      (isSign && (!signatureImage || !signaturePosition)) ||
      (isRemove && pageNumber < 1)
    )
      return;
    setWorking(true);
    setError("");
    setComplete(false);
    setResultMessage("");
    if (isWord) setWordDownload(null);
    try {
      if (isPdfToQr) {
        const parsed = new URL(qrUrl.trim());
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          throw new Error("Enter a shareable link that starts with http:// or https://.");
        }
        const qr = await import("qrcode");
        setQrDataUrl(await qr.toDataURL(parsed.toString(), {
          errorCorrectionLevel: "M",
          margin: 4,
          width: 480,
          color: { dark: "#171527", light: "#ffffff" },
        }));
        setComplete(true);
        setResultMessage("The QR code contains this link. Anyone who scans it needs access to the PDF URL.");
      } else if (isMerge) {
        const blob = await mergePdfFiles(files);
        setPreview({
          blob,
          filename: "pdfly-merged.pdf",
          url: URL.createObjectURL(blob),
        });
      } else if (isSplit) {
        setSplitProgress("Preparing selected pages...");
        const output = await splitSelectedPages(files[0], splitSelection, splitMode === "separate", (page, total) => setSplitProgress(`Preparing file ${page} of ${total}...`));
        setPreview({ blob: output.preview, filename: output.previewFilename, url: URL.createObjectURL(output.preview), download: { blob: output.download, filename: output.downloadFilename } });
        setResultMessage(splitMode === "separate" ? "Your selected pages were downloaded as separate PDFs in a ZIP file." : "Your selected pages were downloaded as one PDF.");
        setSplitProgress("");
      } else if (isRotate || isWatermark || isPageNumbers || isRepair) {
        const blob = isRotate
          ? await rotatePdf(files[0], rotationDegrees)
          : isWatermark
            ? await watermarkPdf(files[0], watermarkText)
            : isPageNumbers
              ? await numberPdfPages(files[0])
              : await repairPdf(files[0]);
        const suffix = isRotate ? "rotated" : isWatermark ? "watermarked" : isPageNumbers ? "numbered" : "repaired";
        const baseName = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({ blob, filename: `${baseName}-${suffix}.pdf`, url: URL.createObjectURL(blob) });
      } else if (isPdfToJpg) {
        const outputs = await convertPdfToJpg(files[0]);
        await downloadImages(outputs, files[0].name, "jpg");
        setComplete(true);
        setResultMessage(`Exported ${outputs.length} page${outputs.length === 1 ? "" : "s"} as JPG${outputs.length > 1 ? " in a ZIP file" : ""}.`);
      } else if (isPdfToPng) {
        const outputs = await convertPdfToPng(files[0]);
        await downloadImages(outputs, files[0].name, "png");
        setComplete(true);
        setResultMessage(`Exported ${outputs.length} page${outputs.length === 1 ? "" : "s"} as PNG${outputs.length > 1 ? " in a ZIP file" : ""}.`);
      } else if (isPdfToPptx) {
        const result = await convertPdfToPowerPoint(files[0], (page, total, stage) => setPresentationProgress(
          stage === "ocr-model" ? "Loading English OCR model..." : stage === "ocr" ? `Recognizing page ${page} of ${total}...` : `Converting page ${page} of ${total}...`,
        ), ocrPresentationPages);
        const baseName = files[0].name.replace(/\.pdf$/i, "") || "document";
        downloadBlob(result.blob, `${baseName}.pptx`);
        setComplete(true);
        setResultMessage(`${result.editablePages} page${result.editablePages === 1 ? " has" : "s have"} editable text.${result.ocrPages ? ` ${result.ocrPages} page${result.ocrPages === 1 ? " was" : "s were"} rebuilt with OCR as text-only slides.` : ""}${result.imageOnlyPages ? ` ${result.imageOnlyPages} page${result.imageOnlyPages === 1 ? " remains" : "s remain"} image-only because text could not be reconstructed.` : ""} Review positioning and formatting in PowerPoint.`);
        setPresentationProgress("");
      } else if (isImageToPdf) {
        const blob = await imagesToPdf(files);
        setPreview({ blob, filename: "images.pdf", url: URL.createObjectURL(blob) });
      } else if (isCompress) {
        setCompressionProgress("Preparing PDF pages...");
        const blob = await compressPdf(files[0], compressionLevel, (current, total) => {
          setCompressionProgress(`Compressing page ${current} of ${total}...`);
        });
        const baseName = files[0].name.replace(/\.pdf$/i, "") || "document";
        if (blob.size >= files[0].size) {
          setComplete(true);
          setResultMessage("This PDF is already smaller than the compressed copy at this quality setting.");
        } else {
          setPreview({ blob, filename: `${baseName}-compressed.pdf`, url: URL.createObjectURL(blob) });
          const saved = Math.round((1 - blob.size / files[0].size) * 100);
          setResultMessage(`Reduced the file by ${saved}% (${formatFileSize(files[0].size)} to ${formatFileSize(blob.size)}).`);
        }
        setCompressionProgress("");
      } else if (isProtect) {
        const blob = await protectPdf(files[0], userPassword, ownerPassword);
        const baseName = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({ blob, filename: `${baseName}-protected.pdf`, url: URL.createObjectURL(blob) });
      } else if (isUnlock) {
        const blob = await unlockPdf(files[0], userPassword);
        const baseName = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({ blob, filename: `${baseName}-unlocked.pdf`, url: URL.createObjectURL(blob) });
      } else if (isEdit) {
        const blob = await addTextToPdf(files[0], editText);
        const baseName = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({ blob, filename: `${baseName}-edited.pdf`, url: URL.createObjectURL(blob) });
      } else if (isPdfToExcel) {
        const result = await convertPdfToExcel(files[0], (page, total) => setSpreadsheetProgress(`Reading page ${page} of ${total}...`));
        const baseName = files[0].name.replace(/\.pdf$/i, "") || "document";
        downloadBlob(result.blob, `${baseName}.xlsx`);
        setComplete(true);
        setResultMessage(`Exported an Excel workbook with one sheet per PDF page. Review the estimated rows and columns.${result.emptyPages.length ? ` ${result.emptyPages.length} page${result.emptyPages.length === 1 ? " has" : "s have"} no selectable text and produced empty sheets; use OCR if needed.` : ""}`);
        setSpreadsheetProgress("");
      } else if (isCompare) {
        const result = await comparePdfFiles(files[0], files[1]);
        setComplete(true);
        setResultMessage(result);
      } else if (isOcr) {
        setOcrProgress("Loading English OCR model...");
        const result = await createSearchableOcrPdf(files[0], (current, total) => {
          setOcrProgress(`Recognizing page ${current} of ${total}...`);
        });
        const baseName = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({ blob: result.blob, filename: `${baseName}-searchable.pdf`, url: URL.createObjectURL(result.blob) });
        setResultMessage(result.emptyPages.length ? `No text was recognized on ${result.emptyPages.length} page${result.emptyPages.length === 1 ? "" : "s"}.` : "Text was recognized on every page.");
        setOcrProgress("");
      } else if (isHtmlToPdf) {
        const printWindow = window.open("", "_blank");
        if (!printWindow) throw new Error("Allow the print preview window to open, then try again.");
        const safeHtml = htmlContent
          .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
          .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
        printWindow.document.open();
        printWindow.document.write(`<!doctype html><html><head><title>PDF document</title><style>body{font:16px/1.6 Arial,sans-serif;max-width:820px;margin:48px auto;padding:0 24px;color:#222}img{max-width:100%} @media print{body{margin:0;max-width:none}}</style></head><body>${safeHtml}</body></html>`);
        printWindow.document.close();
        await printWhenReady(printWindow);
        setComplete(true);
        setResultMessage("Use the print dialog and choose Save as PDF.");
      } else if (isOfficeToPdf) {
        const printWindow = window.open("", "_blank");
        if (!printWindow) throw new Error("Allow the print preview window to open, then try again.");
        let html: string;
        try {
          html = isWordPdf
            ? await convertWordToHtml(files[0])
            : isExcelPdf
              ? await convertExcelToHtml(files[0])
              : await convertPowerPointToHtml(files[0]);
        } catch (error) {
          printWindow.close();
          throw error;
        }
        const officeStyles = `<style>@page{margin:14mm}body{font:14px/1.45 Arial,sans-serif;color:#222;margin:24px}img{max-width:100%}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #cdd2d8;padding:5px 8px;text-align:left}.sheet table{table-layout:fixed;overflow-wrap:anywhere}.sheet{break-after:page}.sheet:last-child{break-after:auto}.slide{break-after:page;page-break-after:always}</style>`;
        printWindow.document.open();
        printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Office to PDF</title>${officeStyles}</head><body>${html}</body></html>`);
        printWindow.document.close();
        await printWhenReady(printWindow);
        setComplete(true);
        setResultMessage("Use the print dialog and choose Save as PDF. Layout may vary from the original Office file.");
      } else if (isOrganize) {
        const blob = await organizePdfPages(arrangedPages);
        const filename = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({
          blob,
          filename: `${filename}-organized.pdf`,
          url: URL.createObjectURL(blob),
        });
      } else if (isSign) {
        if (!signatureImage || !signaturePosition) throw new Error("Choose a position for your signature.");
        const drawnSignature = new Uint8Array(await (await fetch(signatureImage.url)).arrayBuffer());
        const blob = await signPdf(files[0], pageNumber, signaturePosition, drawnSignature);
        const filename = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({
          blob,
          filename: `${filename}-signed.pdf`,
          url: URL.createObjectURL(blob),
        });
      } else if (isRemove) {
        const blob = await removePdfPage(files[0], pageNumber);
        const filename = files[0].name.replace(/\.pdf$/i, "") || "document";
        setPreview({
          blob,
          filename: `${filename}-edited.pdf`,
          url: URL.createObjectURL(blob),
        });
      } else {
        setWordProgress("Reading PDF text...");
        const result = await convertPdfToWord(files[0], (page, total, stage) => {
          setWordProgress(
            stage === "visual"
              ? `Preserving original page ${page} of ${total}...`
              : stage === "ocr-model"
                ? "Loading English OCR model for scanned pages..."
                : stage === "ocr"
                  ? `Recognizing scanned page ${page} of ${total}...`
                  : `Rebuilding editable text for page ${page} of ${total}...`,
          );
        }, preserveWordVisuals);
        const filename = files[0].name.replace(/\.pdf$/i, "") || "document";
        setWordDownload({ blob: result.blob, filename: `${filename}.docx` });
        downloadBlob(result.blob, `${filename}.docx`);
        setComplete(true);
        const wordSummary = preserveWordVisuals
          ? "Word document is ready with visual reference pages and a separate editable text copy."
          : "Word document is ready with editable text. Review the layout and graphics.";
        setResultMessage(`${wordSummary}${result.ocrPages ? ` English OCR was used on ${result.ocrPages} scanned page${result.ocrPages === 1 ? "" : "s"}.` : ""}${result.imageOnlyPages ? ` No text was recognized on ${result.imageOnlyPages} page${result.imageOnlyPages === 1 ? "" : "s"}; the visual is kept instead.` : ""}`);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Something went wrong while processing the PDF.",
      );
    } finally {
      setWorking(false);
      setOcrProgress("");
      setWordProgress("");
      setPresentationProgress("");
      setSpreadsheetProgress("");
    }
  };

  return (
    <div className="tool-workspace-shell">
      <main
        className={`tool-workspace ${isWord ? "word-tool-workspace" : ""}`}
        aria-modal="true"
        role="dialog"
        aria-labelledby="tool-title"
      >
        <header className="tool-modal-header">
          <div className="tool-modal-heading">
            <div className="tool-modal-icon">
              {isMerge ? (
                <Combine size={19} />
              ) : isSign ? (
                <Signature size={19} />
              ) : isRemove ? (
                <Trash2 size={19} />
              ) : isOrganize ? (
                <Files size={19} />
              ) : isRotate ? (
                <RotateCw size={19} />
              ) : isWatermark ? (
                <Stamp size={19} />
              ) : isPageNumbers ? (
                <Hash size={19} />
              ) : isPdfToQr ? (
                <QrCode size={19} />
              ) : isImageToPdf || isPdfToJpg || isPdfToPng ? (
                <Image size={19} />
              ) : isEdit ? (
                <PenLine size={19} />
              ) : isCompare ? (
                <GitCompareArrows size={19} />
              ) : isHtmlToPdf ? (
                <FileType2 size={19} />
              ) : isProtect ? (
                <ShieldCheck size={19} />
              ) : isUnlock ? (
                <LockKeyhole size={19} />
              ) : (
                <FileType2 size={19} />
              )}
            </div>
            <div>
              <h2 id="tool-title">
                {isMerge
                  ? "Merge PDFs"
                  : isSign
                    ? "Sign PDF"
                    : isRemove
                      ? "Remove a page"
                      : isOrganize
                        ? "Organize PDF"
                        : isSplit
                          ? "Split PDF"
                          : isRotate
                            ? "Rotate PDF"
                            : isWatermark
                              ? "Watermark PDF"
                              : isPageNumbers
                                ? "Add page numbers"
                                : isPdfToJpg
                                  ? "PDF to JPG"
                                  : isPdfToPng
                                    ? "PDF to PNG"
                                    : isPdfToQr
                                      ? "PDF to QR Code"
                                    : isPdfToPptx
                                      ? "PDF to PowerPoint"
                                  : isScan
                                    ? "Scan to PDF"
                                    : isImageToPdf
                                      ? "JPG to PDF"
                                    : isRepair
                                      ? "Repair PDF"
                                      : isEdit
                                        ? "Edit PDF"
                                        : isPdfToExcel
                                          ? "PDF to Excel"
                                      : isCompare
                                            ? "Compare PDFs"
                                      : isHtmlToPdf
                                        ? "HTML to PDF"
                                        : isCompress
                                          ? "Compress PDF"
                                          : isProtect
                                            ? "Protect PDF"
                                            : isUnlock
                                              ? "Unlock PDF"
                                              : isWordPdf
                                                ? "Word to PDF"
                                                : isPowerPointPdf
                                                  ? "PowerPoint to PDF"
                                                  : isExcelPdf
                                                    ? "Excel to PDF"
                                                    : isOcr
                                                      ? "OCR PDF"
                                              : "PDF to Word"}
              </h2>
              <p>
                {isMerge
                  ? "Combine files in the order you choose."
                  : isSign
                    ? "Add a signature to a page and save a signed copy."
                    : isRemove
                      ? "Choose a page to remove, then preview the edited PDF."
                      : isOrganize
                        ? "Add PDFs, arrange or remove pages, then preview the result."
                        : isSplit
                          ? "Select and preview pages before saving your new PDF."
                          : isRotate
                            ? "Rotate every page and save a new copy."
                            : isWatermark
                              ? "Add a light text watermark to every page."
                              : isPageNumbers
                                ? "Add page numbers to every page in this PDF."
                                : isPdfToJpg
                                  ? "Export every page as a high-quality JPG image."
                                  : isPdfToPng
                                    ? "Export every page as a crisp, lossless PNG image."
                                    : isPdfToQr
                                      ? "Create a scannable QR code from a shareable PDF link."
                                  : isPdfToPptx
                                    ? "Rebuild selectable PDF text as editable PowerPoint text boxes."
                                  : isScan
                                    ? "Capture or choose document photos and combine them into a PDF."
                                    : isImageToPdf
                                      ? "Combine JPG or PNG images into one PDF."
                                    : isRepair
                                      ? "Rebuild the PDF structure and save a fresh copy."
                                      : isEdit
                                        ? "Add a text label to every page and save an edited copy."
                                        : isPdfToExcel
                                          ? "Estimate rows and columns from selectable PDF text and export an Excel workbook."
                                          : isCompare
                                            ? "Compare selectable text across two PDF files."
                                            : isHtmlToPdf
                                              ? "Write or paste HTML, then save it as a PDF from print preview."
                                              : isCompress
                                                ? "Optimize PDF streams without flattening or rasterizing page content."
                                                : isProtect
                                                  ? "Encrypt the PDF with AES-256 passwords. Keep your passwords safe."
                                                  : isUnlock
                                                    ? "Remove password protection using a password you know."
                                                    : isWordPdf
                                                      ? "Convert a DOCX document using browser print settings."
                                                      : isPowerPointPdf
                                                        ? "Convert a PPTX presentation with one slide per page."
                                                        : isExcelPdf
                                                          ? "Convert XLSX sheets into printable tables."
                                                          : isOcr
                                                            ? "Recognize scanned English text and add a searchable text layer."
                                                : "Turn the text in a PDF into an editable Word document."}
              </p>
            </div>
          </div>
          <div className="tool-header-actions">
            <button type="button" className="tool-home-button" onClick={onHome} aria-label="Go to home" title="Go to home">
              <House size={18} aria-hidden="true" /><span>Home</span>
            </button>
            <button type="button" className="tool-close-button" onClick={onClose} aria-label="Close tool" title="Close tool">
              <X size={19} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className={`tool-modal-body ${isWord && files.length ? "word-conversion-layout" : ""}`}>
          <input
            ref={inputRef}
            type="file"
            accept={isImageToPdf
              ? "image/jpeg,image/png,.jpg,.jpeg,.png"
              : isWordPdf
                ? ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                : isPowerPointPdf
                  ? ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  : isExcelPdf
                    ? ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    : "application/pdf,.pdf"}
            capture={isScan ? "environment" : undefined}
            multiple={isMerge || isOrganize || isImageToPdf || isCompare}
            disabled={(isWord || isSplit || isSign) && working}
            hidden
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          {isWord && files[0] && <WordPdfPreview file={files[0]} />}
          <div className="tool-configuration">
          <button
            className="tool-file-picker"
            hidden={isHtmlToPdf || isPdfToQr}
            disabled={(isWord || isSplit || isSign) && working}
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              addFiles(event.dataTransfer.files);
            }}
          >
            <span className="tool-upload-icon">
              <FileUp size={19} />
            </span>
            <strong>
              {files.length
                ? isImageToPdf
                  ? "Add more images"
                  : isCompare
                    ? "Choose the second PDF"
                    : (isWord || isSplit || isSign) ? "Change PDF" : "Add more PDFs"
                : isImageToPdf
                  ? "Choose JPG or PNG images"
                  : isWordPdf
                    ? "Choose a Word document (.docx)"
                    : isPowerPointPdf
                      ? "Choose a PowerPoint file (.pptx)"
                      : isExcelPdf
                        ? "Choose a spreadsheet (.xlsx)"
                  : "Choose PDF files"}
            </strong>
            <span>
              {isMerge
                ? "Select two or more files, or drop them here"
                : isImageToPdf
                  ? "Select one or more images, or drop them here"
                  : isCompare
                    ? "Select two PDF versions to compare"
                    : isOrganize
                      ? "Select PDF documents to add their pages"
                      : "Select one file, or drop it here"}
            </span>
          </button>
          {isSplit && files[0] && <>
            <SplitPageSelector file={files[0]} selected={splitSelection} onChange={(pages) => { setSplitSelection(pages); setComplete(false); }} disabled={working} />
            <fieldset className="split-output-options" disabled={working}>
              <legend>Download format</legend>
              <label><input type="radio" name="split-output" checked={splitMode === "combined"} onChange={() => setSplitMode("combined")} /> One PDF with selected pages</label>
              <label><input type="radio" name="split-output" checked={splitMode === "separate"} onChange={() => setSplitMode("separate")} /> Separate PDFs in a ZIP file</label>
              <p>Your original file stays unchanged. Forms, signatures, and bookmarks may not be preserved.</p>
            </fieldset>
            {working && <p className="tool-message" role="status">{splitProgress}</p>}
          </>}
          {isHtmlToPdf && (
            <label className="tool-option-field html-content-field">
              <span>HTML content</span>
              <textarea value={htmlContent} onChange={(event) => setHtmlContent(event.target.value)} rows={12} spellCheck={false} />
            </label>
          )}
          {isPdfToQr && (
            <>
              <label className="tool-option-field">
                <span>Shareable PDF link</span>
                <input
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  value={qrUrl}
                  onChange={(event) => {
                    setQrUrl(event.target.value);
                    setQrDataUrl("");
                    setComplete(false);
                  }}
                  placeholder="https://example.com/document.pdf"
                />
                <small>Upload your PDF to a place people can access, then paste its link here. The QR code only contains the link.</small>
              </label>
              {qrDataUrl && (
                <div className="qr-result">
                  <img src={qrDataUrl} alt="QR code for the PDF link" />
                  <a className="button-primary" href={qrDataUrl} download="pdf-link-qr.png">
                    <FileUp size={16} /> Download QR PNG
                  </a>
                </div>
              )}
            </>
          )}
          {isRotate && (
            <label className="tool-option-field">
              <span>Rotate pages</span>
              <select value={rotationDegrees} onChange={(event) => setRotationDegrees(Number(event.target.value))}>
                <option value={90}>90° clockwise</option>
                <option value={180}>180°</option>
                <option value={270}>270° clockwise</option>
              </select>
            </label>
          )}
          {isWatermark && (
            <label className="tool-option-field">
              <span>Watermark text</span>
              <input value={watermarkText} maxLength={60} onChange={(event) => setWatermarkText(event.target.value)} placeholder="Enter watermark text" />
            </label>
          )}
          {isEdit && (
            <label className="tool-option-field">
              <span>Text to add</span>
              <input value={editText} maxLength={120} onChange={(event) => setEditText(event.target.value)} placeholder="Enter text to place on each page" />
            </label>
          )}
          {isCompress && (
            <>
              <label className="tool-option-field">
                <span>Compression level</span>
                <select value={compressionLevel} onChange={(event) => setCompressionLevel(event.target.value as CompressionLevel)}>
                  <option value="clear">Clear · best readability</option>
                  <option value="balanced">Balanced · smaller with good detail</option>
                  <option value="smallest">Smallest file · reduced detail</option>
                </select>
                <small>Higher clarity keeps small text easier to read. Compressed pages are images, so text won’t be selectable or searchable.</small>
              </label>
              {isCompress && working && <p className="tool-message" role="status">{compressionProgress}</p>}
            </>
          )}
          {isProtect && (
            <>
              <div className="tool-option-fields">
                <label className="tool-option-field">
                  <span>Open password</span>
                  <input type="password" autoComplete="new-password" minLength={8} value={userPassword} onChange={(event) => setUserPassword(event.target.value)} placeholder="At least 8 characters" />
                </label>
                <label className="tool-option-field">
                  <span>Owner password</span>
                  <input type="password" autoComplete="new-password" minLength={8} value={ownerPassword} onChange={(event) => setOwnerPassword(event.target.value)} placeholder="At least 8 characters" />
                </label>
              </div>
              <p className="tool-hint">Files and passwords are processed on this device. AES-256 encryption is used for the new copy.</p>
            </>
          )}
          {isUnlock && (
            <label className="tool-option-field">
              <span>Current PDF password</span>
              <input type="password" autoComplete="current-password" value={userPassword} onChange={(event) => setUserPassword(event.target.value)} placeholder="Enter the password you know" />
            </label>
          )}
          {isWord && (
            <>
              <label className="tool-check-field">
                <input
                  type="checkbox"
                  checked={preserveWordVisuals}
                  disabled={working}
                  onChange={(event) => {
                    setPreserveWordVisuals(event.target.checked);
                    setWordDownload(null);
                    setComplete(false);
                  }}
                />
                <span>Also include visual copies of the original pages</span>
              </label>
              <p className="tool-hint">
                Editable text is reconstructed, so layouts and graphics may change. Select this option to include full-page visual references before the editable text. Scanned pages use English OCR. {isExtension ? "The OCR model is included in the extension." : "The first OCR run downloads the model."}
              </p>
            </>
          )}
          {isWord && working && <p className="tool-message" role="status">{wordProgress}</p>}
          {isPdfToPptx && <>
            <label className="tool-check-field">
              <input type="checkbox" checked={ocrPresentationPages} onChange={(event) => setOcrPresentationPages(event.target.checked)} />
              <span>Use OCR to make image-only pages editable</span>
            </label>
            <p className="tool-hint">Selectable text becomes editable text boxes; graphics stay in the background. OCR creates text-only slides, so images and graphics on those pages are not retained. Without OCR, unsupported pages remain images. Fonts and placement may vary. {isExtension ? "The English OCR model is included in the extension." : "The first OCR run downloads an English model."}</p>
          </>}
          {isPdfToPptx && working && <p className="tool-message" role="status">{presentationProgress}</p>}
          {isPdfToExcel && (
            <p className="tool-hint">Each PDF page becomes a sheet. Rows and columns are estimates; simple numbers become numeric cells, while IDs and ambiguous values stay as text. Scanned pages need OCR first.</p>
          )}
          {isPdfToExcel && working && <p className="tool-message" role="status">{spreadsheetProgress}</p>}
          {isExcelPdf && <p className="tool-hint">Prints sheet values and merged cells. Formulas use cached results; charts, styles and exact print layouts may not be preserved. Choose Save as PDF in the print dialog.</p>}
          {isOcr && (
            <p className="tool-hint">{isExtension ? "The English OCR model is included in the extension." : "The first run downloads an English OCR model."} Your PDF pages are recognized and rebuilt locally as a searchable copy.</p>
          )}
          {isOcr && working && <p className="tool-message" role="status">{ocrProgress}</p>}

          {files.length > 0 && !isOrganize && (
            <div className="tool-file-list">
              <div className="tool-file-list-heading">
                <span>
                  {isMerge ? `FILES · ${files.length}` : "SELECTED FILE"}
                </span>
                {isMerge && <span>Use arrows to set order</span>}
              </div>
              {files.map((file, index) => (
                <div
                  className="tool-file-row"
                  key={`${file.name}-${file.lastModified}-${index}`}
                >
                  <span className="tool-file-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="tool-file-name" title={file.name}>
                    {file.name}
                  </span>
                  <span className="tool-file-size">
                    {file.size >= 1024 * 1024
                      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                      : `${Math.max(1, Math.round(file.size / 1024))} KB`}
                  </span>
                  <div className="tool-file-actions">
                    {isMerge && (
                      <>
                        <button
                          className="icon-button"
                          aria-label={`Move ${file.name} up`}
                          disabled={index === 0}
                          onClick={() => moveFile(index, -1)}
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`Move ${file.name} down`}
                          disabled={index === files.length - 1}
                          onClick={() => moveFile(index, 1)}
                        >
                          <ArrowDown size={15} />
                        </button>
                      </>
                    )}
                    <button
                      className="icon-button remove-file"
                      aria-label={`Remove ${file.name}`}
                      disabled={(isWord || isSplit || isSign) && working}
                      onClick={() => {
                        setFiles((current) =>
                          current.filter((_, fileIndex) => fileIndex !== index),
                        );
                        if (isWord) { setWordDownload(null); setComplete(false); setResultMessage(""); }
                        if (isSplit) { setSplitSelection([]); setComplete(false); setResultMessage(""); }
                        if (isSign) { setSignaturePosition(null); setComplete(false); }
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isOrganize && arrangedPages.length > 0 && (
            <div className="organize-pages">
              <div className="tool-file-list-heading">
                <span>PAGE ORDER · {arrangedPages.length}</span>
                <span>Drag pages or use arrows to arrange</span>
              </div>
              <div className="organize-page-list">
                {arrangedPages.map((page, index) => (
                  <div
                    className={`organize-page-row ${
                      draggedPage === index ? "dragging" : ""
                    }`}
                    key={page.id}
                    draggable
                    onDragStart={(event) => {
                      setDraggedPage(index);
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", String(index));
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const from = Number(event.dataTransfer.getData("text/plain"));
                      if (Number.isInteger(from)) movePage(from, index);
                      setDraggedPage(null);
                    }}
                    onDragEnd={() => setDraggedPage(null)}
                  >
                    <span className="tool-file-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="organize-page-copy">
                      <strong title={page.file.name}>{page.file.name}</strong>
                      <span>Page {page.pageNumber}</span>
                    </div>
                    <div className="tool-file-actions">
                      <button
                        className="icon-button"
                        aria-label={`Move page ${index + 1} up`}
                        disabled={index === 0}
                        onClick={() => movePage(index, index - 1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Move page ${index + 1} down`}
                        disabled={index === arrangedPages.length - 1}
                        onClick={() => movePage(index, index + 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        className="icon-button remove-file"
                        aria-label={`Remove page ${index + 1}`}
                        onClick={() =>
                          setArrangedPages((current) =>
                            current.filter((_, pageIndex) => pageIndex !== index),
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {isOrganize && working && (
            <p className="tool-message" role="status">
              Preparing PDF pages...
            </p>
          )}

          {isSign && files.length > 0 && (
            <div className="sign-options">
              <div className="signature-mode-switch">
                <button
                  className={signatureMode === "draw" ? "selected" : ""}
                  disabled={working}
                  onClick={() => { setSignatureDrawn(false); setSignatureMode("draw"); }}
                >
                  Draw signature
                </button>
                <button
                  className={signatureMode === "type" ? "selected" : ""}
                  disabled={working}
                  onClick={() => { setSignatureDrawn(false); setSignatureMode("type"); }}
                >
                  Type signature
                </button>
              </div>
              {signatureMode === "draw" ? (
                <div className="signature-pad-wrap">
                  <canvas
                    ref={signatureRef}
                    className="signature-pad"
                    width={640}
                    height={180}
                    aria-label="Draw your signature here"
                    onPointerDown={working ? undefined : startDrawing}
                    onPointerMove={working ? undefined : drawSignature}
                    onPointerUp={stopDrawing}
                    onPointerCancel={stopDrawing}
                    onLostPointerCapture={stopDrawing}
                  />
                  <div className="signature-pad-caption">
                    <span>Draw your signature</span>
                    <button onClick={clearSignature} disabled={working || !signatureDrawn}>
                      Clear
                    </button>
                  </div>
                </div>
              ) : (
                <label className="typed-signature-field">
                  <span>Type your name</span>
                  <input
                    value={signatureText}
                    disabled={working}
                    onChange={(event) => setSignatureText(event.target.value)}
                    placeholder="Your full name"
                    maxLength={80}
                  />
                  {signatureText && (
                    <span className="typed-signature-preview">
                      {signatureText}
                    </span>
                  )}
                </label>
              )}
              <SignPlacementPreview file={files[0]} page={pageNumber} setPage={setPageNumber} signature={signatureImage} position={signaturePosition} onPosition={setSignaturePosition} disabled={working} />
              <p className="tool-hint">Your original PDF stays unchanged. This adds a visible signature; it is not a verified digital signature.</p>
            </div>
          )}

          {isRemove && files.length > 0 && (
            <div className="sign-options remove-page-options">
              <label className="remove-page-field">
                <span>Page to remove</span>
                <input
                  type="number"
                  min={1}
                  value={pageNumber}
                  onChange={(event) =>
                    setPageNumber(Math.max(1, Number(event.target.value) || 1))
                  }
                />
              </label>
              <p className="tool-hint">
                The original stays unchanged. PDFly will create a new copy for
                preview.
              </p>
            </div>
          )}

          {error && (
            <p className="tool-message tool-error" role="alert">
              {error}
            </p>
          )}
          {complete && isWord && wordDownload ? (
            <div className="word-conversion-success" role="status">
              <span className="word-conversion-success-icon"><Check size={17} /></span>
              <div>
                <strong>Your Word file is ready</strong>
                <p>{resultMessage}</p>
                <button type="button" onClick={runTool}>Convert again</button>
              </div>
            </div>
          ) : complete && (
            <p className="tool-message tool-success">
              <Check size={15} /> {resultMessage || "Done. Your download is ready."}
            </p>
          )}
          </div>
        </div>

        <footer className="tool-modal-footer">
          <span>Free to use · Files stay on your device</span>
          <button
            className="button-primary"
            disabled={
              working ||
              (!files.length && !isHtmlToPdf && !isPdfToQr) ||
              (isPdfToQr && !qrUrl.trim()) ||
              (isHtmlToPdf && !htmlContent.trim()) ||
              ((isMerge || isCompare) && files.length < 2) ||
              (isOrganize && arrangedPages.length === 0) ||
              (isSplit && splitSelection.length === 0) ||
              (isSign && signatureMode === "draw" && !signatureDrawn) ||
              (isSign && (!signatureImage || !signaturePosition)) ||
              (isEdit && !editText.trim()) ||
              (isProtect && (userPassword.trim().length < 8 || ownerPassword.trim().length < 8)) ||
              (isUnlock && !userPassword.trim()) ||
              (isSign && signatureMode === "type" && !signatureText.trim()) ||
              (isRemove && pageNumber < 1)
            }
            onClick={() => isWord && wordDownload ? downloadBlob(wordDownload.blob, wordDownload.filename) : void runTool()}
          >
            {working ? (
              <LoaderCircle className="spinning" size={16} />
            ) : isWord && wordDownload ? (
              <Download size={16} />
            ) : isMerge ? (
              <Combine size={16} />
            ) : isSign ? (
              <Signature size={16} />
            ) : isOrganize ? (
              <Files size={16} />
            ) : isSplit ? (
              <Files size={16} />
            ) : isRotate ? (
              <RotateCw size={16} />
            ) : isWatermark ? (
              <Stamp size={16} />
            ) : isPageNumbers ? (
              <Hash size={16} />
            ) : isPdfToQr ? (
              <QrCode size={16} />
            ) : isImageToPdf || isPdfToJpg || isPdfToPng ? (
              <Image size={16} />
            ) : isEdit ? (
              <PenLine size={16} />
            ) : isCompare ? (
              <GitCompareArrows size={16} />
            ) : isProtect ? (
              <ShieldCheck size={16} />
            ) : isUnlock ? (
              <LockKeyhole size={16} />
            ) : isOfficeToPdf ? (
              <FileType2 size={16} />
            ) : isCompress ? (
              <FileType2 size={16} />
            ) : (
              <FileType2 size={16} />
            )}
            {working
              ? "Processing..."
              : isWord && wordDownload
                ? "Download Word file"
              : isMerge
                ? "Preview merged PDF"
                : isSign
                  ? "Preview signed PDF"
                  : isRemove
                    ? "Preview edited PDF"
                    : isOrganize
                      ? "Preview organized PDF"
                  : isSplit
                    ? "Preview selected pages"
                    : isPdfToJpg
                      ? "Convert to JPG"
                                        : isPdfToPng
                                          ? "Convert to PNG"
                                          : isPdfToQr
                                            ? "Generate QR Code"
                      : isPdfToPptx
                        ? "Convert to PowerPoint"
                      : isRotate
                        ? "Preview rotated PDF"
                        : isWatermark
                          ? "Preview watermarked PDF"
                          : isPageNumbers
                            ? "Preview numbered PDF"
                            : isImageToPdf
                              ? "Preview new PDF"
                              : isRepair
                                ? "Preview repaired PDF"
                                : isEdit
                                  ? "Preview edited PDF"
                                  : isPdfToExcel
                                    ? "Export Excel workbook"
                                    : isCompare
                                      ? "Compare PDFs"
                                      : isPdfToPptx
                                        ? "Export PowerPoint"
                                      : isCompress
                                        ? "Compress PDF"
                                        : isProtect
                                          ? "Protect PDF"
                                          : isUnlock
                                            ? "Unlock PDF"
                                            : isOfficeToPdf
                                              ? "Open print preview"
                                      : "Convert to Word"}
          </button>
        </footer>
      </main>
      {preview && (
        <div
          className="pdf-preview-backdrop"
          onMouseDown={(event) => {
            event.stopPropagation();
            setPreview(null);
          }}
        >
          <section
            className="pdf-preview-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-preview-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="pdf-preview-header">
              <div>
                <h2 id="pdf-preview-title">
                  {isSplit
                    ? "Selected pages preview"
                    : isSign
                    ? "Signed PDF preview"
                    : isRemove
                      ? "Edited PDF preview"
                      : isOrganize
                        ? "Organized PDF preview"
                        : isRotate
                          ? "Rotated PDF preview"
                          : isWatermark
                            ? "Watermarked PDF preview"
                            : isPageNumbers
                              ? "Numbered PDF preview"
                              : isImageToPdf
                                ? "Images PDF preview"
                                : isRepair
                                  ? "Repaired PDF preview"
                              : isEdit
                                ? "Edited PDF preview"
                              : isOcr
                                ? "Searchable PDF preview"
                              : isCompress
                                ? "Compressed PDF preview"
                              : isProtect
                                ? "Protected PDF preview"
                              : isUnlock
                                ? "Unlocked PDF preview"
                                  : "Merged PDF preview"}
                </h2>
                <span>{preview.filename}</span>
                {isSplit && splitMode === "separate" && <span>Each selected page will be downloaded as a separate PDF in a ZIP file.</span>}
                {(isCompress || isOcr) && resultMessage && <span>{resultMessage}</span>}
              </div>
              <button
                className="icon-button"
                aria-label="Back to editing"
                onClick={() => setPreview(null)}
              >
                <X size={18} />
              </button>
            </header>
            <iframe
              className="pdf-preview-frame"
              src={preview.url}
              title={`${preview.filename} preview`}
            />
            <footer className="pdf-preview-footer">
              <button
                className="button-secondary"
                onClick={() => setPreview(null)}
              >
                Back to editing
              </button>
              <button
                className="button-primary"
                onClick={() => {
                  downloadBlob(preview.download?.blob ?? preview.blob, preview.download?.filename ?? preview.filename);
                  setPreview(null);
                  setComplete(true);
                }}
              >
                <FileUp size={16} /> {preview.download?.filename.endsWith(".zip") ? "Download ZIP" : "Download PDF"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
