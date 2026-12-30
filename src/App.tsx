import { useState } from "react";
import Dashboard from "./components/Dashboard";
import Reader from "./components/Reader";
import Sidebar from "./components/Sidebar";
import { documents as initialDocuments } from "./data";
import type { NavigationItem, PdfDocument } from "./types";

export default function App() {
  const [active, setActive] = useState<NavigationItem>("Home");
  const [docs, setDocs] = useState(initialDocuments);
  const [currentDocument, setCurrentDocument] = useState<PdfDocument | null>(
    null,
  );
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);

  const openDocument = (doc: PdfDocument) => setCurrentDocument(doc);
  const onUpload = (file: File) => {
    const doc: PdfDocument = {
      id: `${Date.now()}`,
      name: file.name,
      size:
        file.size > 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.max(1, Math.round(file.size / 1024))} KB`,
      opened: "Just now",
      pages: 1,
      kind: "report",
      color: "lavender",
      starred: false,
      file,
    };
    setDocs((prev) => [doc, ...prev]);
    setCurrentDocument(doc);
  };
  return (
    <div
      className={`app-shell ${dark ? "dark-theme" : ""} ${currentDocument ? "reader-app" : ""} ${active === "Home" ? "home-view" : ""} ${!currentDocument ? "main-pages-view" : ""}`}
    >
      {!currentDocument && (
        <>
          <Sidebar
            active={active}
            onNavigate={setActive}
            collapsed={collapsed}
            onCollapse={() => setCollapsed((v) => !v)}
            dark={dark}
            onTheme={() => setDark((v) => !v)}
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
          />
          <Dashboard
            active={active}
            onNavigate={setActive}
            onOpen={openDocument}
            docs={docs}
            onStar={(id) =>
              setDocs((prev) =>
                prev.map((doc) =>
                  doc.id === id ? { ...doc, starred: !doc.starred } : doc,
                ),
              )
            }
            onUpload={onUpload}
            onOpenSidebar={() => setMobileOpen(true)}
          />
        </>
      )}
      {currentDocument && (
        <Reader
          document={currentDocument}
          onBack={() => setCurrentDocument(null)}
          onTools={() => {
            setCurrentDocument(null);
            setActive("PDF Tools");
          }}
        />
      )}
    </div>
  );
}
