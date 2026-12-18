import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  LoaderCircle,
  Moon,
  Paintbrush,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { StudioConfig } from '../types';
import { BrandLogo } from './controls';
import { ColorRulesPage } from './ColorRulesPage';
import { EditStudio } from './EditStudio';

export type StudioRoute = 'edit' | 'config';
export type ConfigLoadState = 'loading' | 'ready' | 'error';
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface DesignerAppProps {
  route: StudioRoute;
  studio: StudioConfig;
  configState: ConfigLoadState;
  configError: string | null;
  saveState: SaveState;
  saveError: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
  onChangeStudio: (next: StudioConfig) => void;
  onRetryLoad: () => void;
  onRetrySave: () => void;
}

function designerLink(navigate: (path: string) => void, path: string) {
  return (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigate(path);
  };
}

function SaveStatus({
  saveState,
  saveError,
  studio,
  onRetrySave,
}: {
  saveState: SaveState;
  saveError: string | null;
  studio: StudioConfig;
  onRetrySave: () => void;
}) {
  if (saveState === 'saving') {
    return (
      <span className="save-status is-saving" role="status" aria-live="polite">
        <LoaderCircle size={13} className="spin" aria-hidden="true" />
        Saving to R2…
      </span>
    );
  }
  if (saveState === 'error') {
    return (
      <span className="save-status is-error" role="alert" title={saveError ?? undefined}>
        <AlertTriangle size={13} aria-hidden="true" />
        <span className="save-status-text">Save failed</span>
        <button type="button" className="save-retry" onClick={onRetrySave}>
          <RefreshCw size={11} aria-hidden="true" />
          Retry
        </button>
      </span>
    );
  }
  if (saveState === 'saved') {
    return (
      <span className="save-status is-saved" role="status" aria-live="polite">
        <CheckCircle2 size={13} aria-hidden="true" />
        Saved to R2
      </span>
    );
  }
  return (
    <span className="save-status" role="status">
      {studio.updatedAt ? 'Synced with R2' : 'Autosave on'}
    </span>
  );
}

export function DesignerApp({
  route,
  studio,
  configState,
  configError,
  saveState,
  saveError,
  theme,
  onToggleTheme,
  onNavigate,
  onChangeStudio,
  onRetryLoad,
  onRetrySave,
}: DesignerAppProps) {
  return (
    <div className="designer-app">
      <header className="designer-topbar">
        <a className="brand designer-brand" href="/" onClick={designerLink(onNavigate, '/')} aria-label={`${studio.brand.name} editor`}>
          <BrandLogo brand={studio.brand} size={28} />
          <span className="brand-name">{studio.brand.name}</span>
          <span className="brand-badge">Designer</span>
        </a>

        <nav className="designer-nav" aria-label="Studio sections">
          <a href="/" className="designer-nav-link" onClick={designerLink(onNavigate, '/')}>
            <Paintbrush size={14} aria-hidden="true" />
            Editor
          </a>
          <a
            href="/edit"
            className={`designer-nav-link ${route === 'edit' ? 'is-active' : ''}`}
            aria-current={route === 'edit' ? 'page' : undefined}
            onClick={designerLink(onNavigate, '/edit')}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            Studio setup
          </a>
          <a
            href="/config"
            className={`designer-nav-link ${route === 'config' ? 'is-active' : ''}`}
            aria-current={route === 'config' ? 'page' : undefined}
            onClick={designerLink(onNavigate, '/config')}
          >
            <Palette size={14} aria-hidden="true" />
            Color rules
          </a>
        </nav>

        <div className="designer-actions">
          {configState === 'ready' ? (
            <SaveStatus saveState={saveState} saveError={saveError} studio={studio} onRetrySave={onRetrySave} />
          ) : null}
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light interface' : 'Switch to dark interface'}
            title={theme === 'dark' ? 'Light interface' : 'Dark interface'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <a className="btn btn-primary btn-sm designer-open" href="/" onClick={designerLink(onNavigate, '/')}>
            Open editor
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
      </header>

      <main className="designer-main">
        <div className="designer-container">
          {configState === 'loading' ? (
            <div className="designer-state" role="status" aria-live="polite">
              <LoaderCircle size={24} className="spin" aria-hidden="true" />
              <h1>Loading studio setup…</h1>
              <p>Fetching the studio configuration from R2.</p>
            </div>
          ) : configState === 'error' ? (
            <div className="designer-state is-error" role="alert">
              <span className="designer-state-icon">
                <AlertTriangle size={22} aria-hidden="true" />
              </span>
              <h1>Studio configuration unavailable</h1>
              <p>{configError || 'The studio config could not be loaded from the config service.'}</p>
              <p className="designer-state-hint">
                Editors can keep working with the built-in defaults. Retry once the asset service is reachable.
              </p>
              <button type="button" className="btn btn-primary" onClick={onRetryLoad}>
                <RefreshCw size={14} aria-hidden="true" />
                Retry loading
              </button>
            </div>
          ) : route === 'edit' ? (
            <EditStudio studio={studio} onChange={onChangeStudio} />
          ) : (
            <ColorRulesPage studio={studio} onChange={onChangeStudio} />
          )}
        </div>
      </main>
    </div>
  );
}
