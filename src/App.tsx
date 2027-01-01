import { useCallback, useEffect, useState } from "react";
import Dashboard from "./components/Dashboard";
import Reader from "./components/Reader";
import Sidebar from "./components/Sidebar";
import { deleteDocument, loadDocuments, saveDocument } from "./lib/library";
import { clearReaderSession, readReaderSession, writeReaderSession } from "./lib/readerSession";
import type { NavigationItem, PdfDocument } from "./types";

export default function App() {
  const [active, setActive] = useState<NavigationItem>("Home");
  const [docs, setDocs] = useState<PdfDocument[]>([]);
  const [currentDocument, setCurrentDocument] = useState<PdfDocument | null>(null);
  const [initialSession] = useState(readReaderSession);
  const [restoringReader, setRestoringReader] = useState(() => initialSession !== null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("pdfly-theme") === "dark");
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void loadDocuments().then((saved) => {
      if (cancelled) return;
      setDocs((current) => [...current, ...saved.filter((doc) => !current.some((item) => item.id === doc.id))]);
      if (initialSession) {
        const document = saved.find((item) => item.id === initialSession.id && item.file);
        if (document) setCurrentDocument({ ...document, lastPage: initialSession.page });
        else {
          clearReaderSession();
          setStorageError("Your last document could not be restored. Please open the PDF again.");
        }
      }
    }).catch(() => {
      if (!cancelled) setStorageError(initialSession ? "Your last document could not be restored. Please open the PDF again." : "Your saved library could not be opened. Documents will only be available for this session.");
    }).finally(() => { if (!cancelled) setRestoringReader(false); });
    return () => { cancelled = true; };
  }, [initialSession]);
  useEffect(() => { localStorage.setItem("pdfly-theme", dark ? "dark" : "light"); }, [dark]);

  const persist = (doc: PdfDocument) => {
    void saveDocument(doc).catch(() => setStorageError("The library could not be saved. Check your device storage; changes may not be available next time."));
  };
  const updateDocument = (doc: PdfDocument) => {
    setDocs((prev) => prev.map((item) => item.id === doc.id ? doc : item));
    persist(doc);
  };
  const openDocument = (doc: PdfDocument) => {
    const updated = { ...doc, opened: "Just now", lastOpened: Date.now() };
    updateDocument(updated);
    writeReaderSession({ id: updated.id, page: updated.lastPage ?? 1 });
    setCurrentDocument(updated);
  };
  const onUpload = (file: File) => {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setStorageError("Please choose a PDF file.");
      return;
    }
    const doc: PdfDocument = {
      id: crypto.randomUUID(), name: file.name,
      size: file.size > 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`,
      opened: "Just now", lastOpened: Date.now(), pages: 0, kind: "report", color: "lavender", starred: false, file,
    };
    setDocs((prev) => [doc, ...prev]);
    persist(doc);
    writeReaderSession({ id: doc.id, page: 1 });
    setCurrentDocument(doc);
  };
  const currentDocumentId = currentDocument?.id;
  const updateReaderPage = useCallback((page: number) => {
    if (currentDocumentId) writeReaderSession({ id: currentDocumentId, page });
  }, [currentDocumentId]);
  const leaveReader = () => {
    clearReaderSession();
    setCurrentDocument(null);
  };
  return (
    <div className={`app-shell ${dark ? "dark-theme" : ""} ${currentDocument ? "reader-app" : ""} ${active === "Home" ? "home-view" : ""} ${!currentDocument ? "main-pages-view" : ""}`}>
      {storageError && <div className="library-notice" role="alert">{storageError} <button onClick={() => setStorageError("")} aria-label="Dismiss notice">×</button></div>}
      {restoringReader ? <div className="reader-restore-status" role="status"><span className="spinning-indicator" /> Restoring your PDF…</div> : !currentDocument ? <>
        <Sidebar active={active} onNavigate={setActive} collapsed={collapsed} onCollapse={() => setCollapsed((v) => !v)} dark={dark} onTheme={() => setDark((v) => !v)} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
        <Dashboard active={active} onNavigate={setActive} onOpen={openDocument} docs={docs} onStar={(id) => {
          const doc = docs.find((item) => item.id === id);
          if (doc) updateDocument({ ...doc, starred: !doc.starred });
        }} onRemove={(id) => {
          void deleteDocument(id).then(() => setDocs((prev) => prev.filter((doc) => doc.id !== id))).catch(() => setStorageError("The document could not be removed from your library."));
        }} onUpload={onUpload} onOpenSidebar={() => setMobileOpen(true)} />
      </> : <Reader document={currentDocument} onPageChange={updateReaderPage} onDocumentUpdate={(changes) => {
        const updated = { ...currentDocument, ...changes };
        setCurrentDocument(updated);
        updateDocument(updated);
      }} onBack={() => { leaveReader(); setActive("Home"); }} onTools={() => { leaveReader(); setActive("PDF Tools"); }} />}
    </div>
  );
}
