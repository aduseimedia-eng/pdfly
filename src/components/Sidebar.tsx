import {
  ChevronLeft,
  FileClock,
  Files,
  Home,
  Moon,
  Settings2,
  Star,
  Sun,
  X,
} from "lucide-react";
import Brand from "./Brand";
import type { NavigationItem } from "../types";

type Props = {
  active: NavigationItem;
  onNavigate: (item: NavigationItem) => void;
  collapsed: boolean;
  onCollapse: () => void;
  dark: boolean;
  onTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
};

const links: { name: NavigationItem; icon: typeof Home }[] = [
  { name: "Home", icon: Home },
  { name: "Recent", icon: FileClock },
  { name: "Starred", icon: Star },
  { name: "All Documents", icon: Files },
];

export default function Sidebar({
  active,
  onNavigate,
  collapsed,
  onCollapse,
  dark,
  onTheme,
  mobileOpen,
  onCloseMobile,
}: Props) {
  return (
    <>
      {mobileOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`sidebar ${collapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "sidebar-mobile-open" : ""}`}
      >
        <div className="sidebar-top">
          <Brand />
          <button
            className="icon-button collapse-btn"
            onClick={onCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            className="icon-button mobile-close"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav">
          {links.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`nav-link ${active === name ? "active" : ""}`}
              onClick={() => {
                onNavigate(name);
                onCloseMobile();
              }}
              title={collapsed ? name : undefined}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{name}</span>
              {name === "Recent" && <span className="nav-count">4</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="storage-card">
            <div className="storage-head">
              <span>Storage</span>
              <span>24%</span>
            </div>
            <div className="storage-track">
              <span />
            </div>
            <div className="storage-foot">2.4 GB of 10 GB used</div>
          </div>
          <button
            className="nav-link"
            onClick={onTheme}
            title={dark ? "Light mode" : "Dark mode"}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            <span>{dark ? "Light mode" : "Dark mode"}</span>
            <span className={`switch ${dark ? "on" : ""}`} />
          </button>
          <button className="nav-link">
            <Settings2 size={18} />
            <span>Settings</span>
          </button>
          <div className="profile">
            <div className="avatar">JD</div>
            <div className="profile-copy">
              <strong>Jordan Davis</strong>
              <small>Personal workspace</small>
            </div>
            <span className="profile-more">•••</span>
          </div>
        </div>
      </aside>
    </>
  );
}
