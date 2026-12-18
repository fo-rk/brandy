import { BookmarkPlus, ChevronRight, Download, LayoutTemplate, Menu, Redo2, Undo2 } from 'lucide-react';
import type { FormatDef } from '../types';

interface TopbarProps {
  brandName: string;
  name: string;
  format: FormatDef;
  canUndo: boolean;
  canRedo: boolean;
  sidebarOpen: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSidebar: () => void;
  onOpenExport: () => void;
  onOpenTemplates: () => void;
  onOpenSaveTemplate: () => void;
}

export function Topbar({
  brandName,
  name,
  format,
  canUndo,
  canRedo,
  sidebarOpen,
  onUndo,
  onRedo,
  onOpenSidebar,
  onOpenExport,
  onOpenTemplates,
  onOpenSaveTemplate,
}: TopbarProps) {
  const displayName = name.trim() || 'Untitled design';
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-btn topbar-menu"
          onClick={onOpenSidebar}
          aria-label="Open design options"
          aria-controls="options-sidebar"
          aria-expanded={sidebarOpen}
        >
          <Menu size={17} />
        </button>
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <span className="crumb crumb-root">{brandName}</span>
          <ChevronRight size={13} className="crumb-sep crumb-sep-root" aria-hidden="true" />
          <span className="crumb crumb-current" aria-current="page" title={displayName}>
            {displayName}
          </span>
          <ChevronRight size={13} className="crumb-sep crumb-sep-format" aria-hidden="true" />
          <span className="crumb crumb-format">{format.name}</span>
        </nav>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (⌘Z)"
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (⇧⌘Z)"
        >
          <Redo2 size={16} />
        </button>
        <span className="topbar-divider" aria-hidden="true" />
        <button
          type="button"
          className="btn btn-secondary btn-sm topbar-btn topbar-templates"
          onClick={onOpenTemplates}
          title="Start from a template"
        >
          <LayoutTemplate size={14} aria-hidden="true" />
          <span className="topbar-btn-label">Templates</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm topbar-btn topbar-save-template"
          onClick={onOpenSaveTemplate}
          title="Save artwork as template"
        >
          <BookmarkPlus size={14} aria-hidden="true" />
          <span className="topbar-btn-label">Save as template</span>
        </button>
        <span className="topbar-divider" aria-hidden="true" />
        <button type="button" className="btn btn-primary export-btn" onClick={onOpenExport} title="Export PNG (⌘E)">
          <Download size={15} aria-hidden="true" />
          <span>
            Export<span className="export-png">&nbsp;PNG</span>
          </span>
        </button>
      </div>
    </header>
  );
}
