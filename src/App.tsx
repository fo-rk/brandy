import { Check } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CropDialog } from './components/CropDialog';
import { DesignerApp } from './components/DesignerApp';
import type { ConfigLoadState, SaveState, StudioRoute } from './components/DesignerApp';
import { ExportDialog } from './components/ExportDialog';
import { SaveTemplateDialog } from './components/SaveTemplateDialog';
import { Sidebar } from './components/Sidebar';
import type { AssetsState, ElementPatch } from './components/Sidebar';
import { TemplatePicker } from './components/TemplatePicker';
import { Topbar } from './components/Topbar';
import { Workspace } from './components/Workspace';
import { ensureTypographyFonts, loadUiFonts } from './data/fonts';
import {
  allowedTextColors,
  createDefaultStudioConfig,
  getStudioFormat,
  getStudioPalette,
} from './data/studio';
import {
  deleteAssetById,
  isSupportedAssetFile,
  listAssets,
  loadAssetImage,
  preloadDocImages,
  uploadAssetFile,
} from './lib/assets';
import type { ExportResult } from './lib/export';
import { clamp } from './lib/color';
import {
  LEGACY_SCALE_KEY,
  SCALE_KEY,
  STORAGE_KEY,
  THEME_KEY,
  applyBackgroundRole,
  createBlankDoc,
  createDefaultDoc,
  createId,
  loadStoredDoc,
  makeImageElement,
  makeTextElement,
  normalizeDocForStudio,
  snapDocElements,
} from './lib/model';
import { fetchStudioConfig, saveStudioConfig } from './lib/studioApi';
import { deleteTemplateById, listTemplates, preloadTemplateImages } from './lib/templates';
import { useHistoryDoc } from './lib/useHistory';
import type {
  AssetInfo,
  ColorRole,
  DesignElement,
  Doc,
  GridPoint,
  ImageElement,
  StudioConfig,
  TemplateRecord,
  TextKind,
} from './types';

type Theme = 'light' | 'dark';
type Route = 'editor' | StudioRoute;
const EXPORT_SCALES = [1, 2, 3, 4];

function initialTheme(): Theme {
  const attr = document.documentElement.dataset.theme;
  return attr === 'dark' ? 'dark' : 'light';
}

function initialScale(): number {
  try {
    const stored = Number(localStorage.getItem(SCALE_KEY) ?? localStorage.getItem(LEGACY_SCALE_KEY));
    if (EXPORT_SCALES.includes(stored)) return stored;
  } catch {
    /* storage can be disabled */
  }
  return 2;
}

function routeFromPath(pathname: string): Route {
  if (pathname === '/edit') return 'edit';
  if (pathname === '/config') return 'config';
  return 'editor';
}

export default function App() {
  const hadStoredDocRef = useRef(false);
  const [initialDoc] = useState<Doc>(() => {
    const stored = loadStoredDoc();
    hadStoredDocRef.current = !!stored;
    return stored ?? createDefaultDoc();
  });
  const initialDocRef = useRef(initialDoc);
  const history = useHistoryDoc(initialDoc);
  const { doc, replace: replaceDoc } = history;
  const docRef = useRef(doc);
  docRef.current = doc;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScale, setExportScale] = useState(initialScale);
  const [fontTick, setFontTick] = useState(0);
  const [imageTick, setImageTick] = useState(0);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastSeq = useRef(0);
  const [route, setRoute] = useState<Route>(() => routeFromPath(window.location.pathname));
  const routeRef = useRef(route);
  routeRef.current = route;

  // Saved templates (persisted in R2 under templates/).
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [templatesState, setTemplatesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerWelcome, setPickerWelcome] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const autoOpenedPickerRef = useRef(false);

  // Studio configuration (persisted in R2 under config/studio.json).
  const [studio, setStudio] = useState<StudioConfig>(() => createDefaultStudioConfig());
  const studioRef = useRef(studio);
  studioRef.current = studio;
  const [configState, setConfigState] = useState<ConfigLoadState>('loading');
  const [configError, setConfigError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const skipNextSave = useRef(true);
  const saveTimer = useRef<number | null>(null);

  // R2 asset library + crop editor state.
  const [assets, setAssets] = useState<AssetInfo[]>([]);
  const [assetsState, setAssetsState] = useState<AssetsState>('loading');
  const [assetsError, setAssetsError] = useState<string | null>(null);
  const [assetBusy, setAssetBusy] = useState(false);
  const assetBusyRef = useRef(false);
  const [cropTargetId, setCropTargetId] = useState<string | null>(null);

  const format = getStudioFormat(studio, doc.formatId);
  const palette = getStudioPalette(studio, doc.paletteId);
  const baseColor = palette.colors[doc.bgRole] ?? palette.colors.base;
  const allowedColors = allowedTextColors(studio, doc.bgRole);
  const cropElement =
    (cropTargetId
      ? doc.elements.find((el): el is ImageElement => el.id === cropTargetId && el.kind === 'image')
      : undefined) ?? null;

  const showToast = useCallback((text: string) => {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current && current.id === toast.id ? null : current));
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // ---------- routing ----------
  useEffect(() => {
    if (!['/', '/edit', '/config'].includes(window.location.pathname)) {
      window.history.replaceState({}, '', '/');
    }
    const onPop = () => setRoute(routeFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((path: string) => {
    const target = path === '/edit' ? '/edit' : path === '/config' ? '/config' : '/';
    if (window.location.pathname !== target) window.history.pushState({}, '', target);
    setRoute(routeFromPath(target));
    setSidebarOpen(false);
    setPickerOpen(false);
    setSaveTemplateOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  // ---------- studio configuration lifecycle ----------
  const loadConfig = useCallback(async () => {
    setConfigState('loading');
    setConfigError(null);
    skipNextSave.current = true;
    try {
      const loaded = await fetchStudioConfig();
      if (loaded) {
        skipNextSave.current = true;
        studioRef.current = loaded;
        setStudio(loaded);
        // A brand-new visitor gets the sample composed for the loaded studio (grid, formats, palette rules).
        // Returning visitors keep their saved project, which the sync effect below rescales/normalises.
        if (!hadStoredDocRef.current && docRef.current === initialDocRef.current) {
          replaceDoc(createDefaultDoc(loaded));
        }
      }
      setConfigState('ready');
    } catch (error) {
      setConfigState('error');
      setConfigError(error instanceof Error ? error.message : 'Could not load the studio configuration.');
    }
  }, [replaceDoc]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const saveConfigNow = useCallback(async () => {
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    setSaveState('saving');
    setSaveError(null);
    try {
      await saveStudioConfig(studioRef.current);
      setSaveState('saved');
    } catch (error) {
      setSaveState('error');
      setSaveError(error instanceof Error ? error.message : 'Could not save the studio configuration.');
    }
  }, []);

  // Debounced autosave whenever a designer edits the studio config.
  useEffect(() => {
    if (configState !== 'ready') return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    setSaveState('saving');
    setSaveError(null);
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      void saveConfigNow();
    }, 550);
    return () => {
      if (saveTimer.current !== null) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
    };
  }, [studio, configState, saveConfigNow]);

  // Warn if the tab closes while a config save is still pending.
  useEffect(() => {
    if (saveState !== 'saving') return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState]);

  // Keep the local document valid against the studio settings (format, palette, grid, rules, weights).
  useEffect(() => {
    if (configState !== 'ready') return;
    const current = docRef.current;
    const fixed = normalizeDocForStudio(current, studioRef.current);
    if (fixed !== current) replaceDoc(fixed);
  }, [studio, configState, replaceDoc]);

  // Load configured Fontsource styles (bundled or streamed from the Fontsource CDN).
  useEffect(() => {
    let cancelled = false;
    ensureTypographyFonts(studio.typography)
      .then(() => {
        if (!cancelled) setFontTick((value) => value + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [studio.typography]);

  useEffect(() => {
    let cancelled = false;
    loadUiFonts()
      .then(() => {
        if (!cancelled) setFontTick((value) => value + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    const brand = studio.brand;
    if (route === 'edit') document.title = `Studio setup · ${brand.name}`;
    else if (route === 'config') document.title = `Color rules · ${brand.name}`;
    else document.title = `${brand.name} — Social canvas studio`;
    const iconLink = document.getElementById('app-favicon') as HTMLLinkElement | null;
    if (iconLink) {
      iconLink.href = brand.icon || '/favicon.svg';
      if (brand.icon) iconLink.removeAttribute('type');
      else iconLink.setAttribute('type', 'image/svg+xml');
    }
  }, [studio.brand, route]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    } catch {
      /* ignore quota / privacy-mode errors */
    }
  }, [doc]);

  useEffect(() => {
    if (selectedId && !doc.elements.some((el) => el.id === selectedId)) {
      setSelectedId(null);
    }
  }, [doc.elements, selectedId]);

  // ---------- R2 asset library ----------
  const refreshAssets = useCallback(async () => {
    setAssetsState('loading');
    setAssetsError(null);
    try {
      const list = await listAssets();
      setAssets(list);
      setAssetsState('ready');
    } catch (error) {
      setAssetsState('error');
      setAssetsError(error instanceof Error ? error.message : 'Could not load the asset library.');
    }
  }, []);

  useEffect(() => {
    void refreshAssets();
  }, [refreshAssets]);

  const imageAssetKey = doc.elements
    .filter((el): el is ImageElement => el.kind === 'image')
    .map((el) => el.assetId)
    .join(',');

  useEffect(() => {
    if (!imageAssetKey) return;
    let cancelled = false;
    preloadDocImages(docRef.current)
      .then((count) => {
        if (!cancelled && count > 0) setImageTick((value) => value + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [imageAssetKey]);

  useEffect(() => {
    if (!cropTargetId) return;
    const stillThere = doc.elements.some((el) => el.id === cropTargetId && el.kind === 'image');
    if (!stillThere) setCropTargetId(null);
  }, [doc.elements, cropTargetId]);

  // ---------- R2 templates + welcome picker ----------
  const refreshTemplates = useCallback(async () => {
    setTemplatesState('loading');
    setTemplatesError(null);
    try {
      const list = await listTemplates();
      setTemplates(list);
      setTemplatesState('ready');
      preloadTemplateImages(list)
        .then((count) => {
          if (count > 0) setImageTick((value) => value + 1);
        })
        .catch(() => undefined);
    } catch (error) {
      setTemplatesState('error');
      setTemplatesError(error instanceof Error ? error.message : 'Could not load the templates.');
    }
  }, []);

  useEffect(() => {
    void refreshTemplates();
  }, [refreshTemplates]);

  // First-time visitors begin with the template picker once the studio has at least one saved template.
  useEffect(() => {
    if (autoOpenedPickerRef.current) return;
    if (route !== 'editor') return;
    if (hadStoredDocRef.current) return;
    if (templatesState !== 'ready' || templates.length === 0) return;
    if (docRef.current !== initialDocRef.current) return;
    autoOpenedPickerRef.current = true;
    setPickerWelcome(true);
    setPickerOpen(true);
  }, [route, templatesState, templates.length]);

  const openTemplatePicker = () => {
    setSidebarOpen(false);
    setCropTargetId(null);
    setExportOpen(false);
    setSaveTemplateOpen(false);
    setPickerWelcome(false);
    setPickerOpen(true);
  };

  const openSaveTemplate = () => {
    setSidebarOpen(false);
    setCropTargetId(null);
    setExportOpen(false);
    setPickerOpen(false);
    setSaveTemplateOpen(true);
  };

  const startFromDoc = (nextDoc: Doc, message: string) => {
    const ready = normalizeDocForStudio(nextDoc, studioRef.current);
    history.reset(ready);
    setSelectedId(null);
    setCropTargetId(null);
    setPickerOpen(false);
    setPickerWelcome(false);
    setSidebarOpen(false);
    showToast(message);
  };

  const pickTemplate = (template: TemplateRecord) => {
    const named: Doc = { ...template.doc, name: (template.name.slice(0, 40) || 'Untitled design') as string };
    startFromDoc(named, `Started from “${template.name}”`);
  };

  const pickBlank = () => {
    startFromDoc(createBlankDoc(studioRef.current), 'Blank canvas ready');
  };

  const pickSample = () => {
    startFromDoc(createDefaultDoc(studioRef.current), 'Sample canvas loaded');
  };

  const handleTemplateSaved = (record: TemplateRecord) => {
    setSaveTemplateOpen(false);
    setTemplates((prev) => [record, ...prev.filter((template) => template.id !== record.id)]);
    setTemplatesState('ready');
    setTemplatesError(null);
    showToast(`Saved “${record.name}” as a template`);
  };

  const handleDeleteTemplate = async (id: string) => {
    const target = templates.find((template) => template.id === id);
    try {
      await deleteTemplateById(id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete the template.');
      throw error;
    }
    setTemplates((prev) => prev.filter((template) => template.id !== id));
    showToast(target ? `Deleted template “${target.name}”` : 'Template deleted');
  };

  // ---------- document editing ----------
  const applyFormat = (formatId: string) => {
    history.apply((d) => (d.formatId === formatId ? d : { ...d, formatId }));
  };

  const applyPalette = (paletteId: string) => {
    history.apply((d) => (d.paletteId === paletteId ? d : { ...d, paletteId }));
  };

  const applyBgRole = (role: ColorRole) => {
    history.apply((d) => (d.bgRole === role ? d : applyBackgroundRole(d, studioRef.current, role)));
  };

  const applyProjectName = (value: string) => {
    history.apply((d) => (d.name === value ? d : { ...d, name: value.slice(0, 40) }), 'project-name');
  };

  const patchElement = useCallback(
    (id: string, patch: ElementPatch, key?: string) => {
      history.apply(
        (d) => ({
          ...d,
          elements: d.elements.map((el) => (el.id === id ? ({ ...el, ...patch } as DesignElement) : el)),
        }),
        key,
      );
    },
    [history.apply],
  );

  const addText = (kind: TextKind) => {
    const element = makeTextElement(doc, kind, studioRef.current);
    history.apply((d) => ({ ...d, elements: [...d.elements, element] }));
    setSelectedId(element.id);
  };

  const deleteElement = (id: string) => {
    history.apply((d) => ({ ...d, elements: d.elements.filter((el) => el.id !== id) }));
    setSelectedId((current) => (current === id ? null : current));
  };

  const duplicateElement = (id: string) => {
    const source = doc.elements.find((el) => el.id === id);
    if (!source) return;
    const { cols, rows } = studioRef.current.grid;
    const limitX = source.kind === 'image' ? cols : cols - 1;
    const limitY = source.kind === 'image' ? rows : rows - 1;
    let nx = doc.snapToGrid ? Math.round(source.x) + 1 : source.x + 1;
    let ny = doc.snapToGrid ? Math.round(source.y) + 1 : source.y + 1;
    if (nx > limitX) nx = clamp(Math.round(source.x) - 1, 0, limitX);
    if (ny > limitY) ny = clamp(Math.round(source.y) - 1, 0, limitY);
    nx = clamp(nx, 0, limitX);
    ny = clamp(ny, 0, limitY);
    const copy = { ...source, id: createId(), x: nx, y: ny } as DesignElement;
    history.apply((d) => ({ ...d, elements: [...d.elements, copy] }));
    setSelectedId(copy.id);
  };

  const toggleGrid = (showGrid: boolean) => {
    history.apply((d) => ({ ...d, showGrid }));
  };

  const toggleSnap = (snapToGrid: boolean) => {
    history.apply((d) => ({
      ...d,
      snapToGrid,
      elements: snapToGrid ? snapDocElements(d.elements, studioRef.current.grid) : d.elements,
    }));
  };

  // ---------- R2 uploads / library actions ----------
  const handleUploadFiles = async (incoming: File[], point: GridPoint | null = null) => {
    if (!incoming.length) return;
    if (assetBusyRef.current) {
      showToast('An upload is already in progress — try again in a moment.');
      return;
    }
    const errors: string[] = [];
    const images: File[] = [];
    for (const file of incoming) {
      if (isSupportedAssetFile(file)) images.push(file);
      else errors.push(`${file.name} is not a supported image.`);
    }
    if (!images.length) {
      showToast(errors[0] || 'No supported images to upload.');
      return;
    }

    assetBusyRef.current = true;
    setAssetBusy(true);
    const uploaded: AssetInfo[] = [];
    try {
      for (const file of images) {
        try {
          const record = await uploadAssetFile(file);
          uploaded.push(record);
          setAssets((prev) => [record, ...prev.filter((item) => item.id !== record.id)]);
        } catch (error) {
          errors.push(error instanceof Error ? error.message : `Could not upload ${file.name}.`);
        }
      }
    } finally {
      assetBusyRef.current = false;
      setAssetBusy(false);
    }

    if (uploaded.length) {
      setAssetsState('ready');
      setAssetsError(null);
      const newElements: DesignElement[] = [];
      let workingDoc = docRef.current;
      uploaded.forEach((asset, index) => {
        const center = point ? { x: point.x + index * 0.8, y: point.y + index * 0.8 } : null;
        const element = makeImageElement(workingDoc, asset, center, studioRef.current);
        newElements.push(element);
        workingDoc = { ...workingDoc, elements: [...workingDoc.elements, element] };
      });
      history.apply((d) => ({ ...d, elements: [...d.elements, ...newElements] }));
      setSelectedId(newElements[0].id);
      setCropTargetId(null);
      setImageTick((value) => value + 1);
      showToast(
        uploaded.length === 1
          ? `Saved ${uploaded[0].name} to R2 and added it to the canvas`
          : `Saved ${uploaded.length} images to R2 and added them to the canvas`,
      );
    }
    if (errors.length) showToast(errors[0]);
  };

  const addAssetToCanvas = async (assetId: string, point: GridPoint | null = null) => {
    const asset = assets.find((item) => item.id === assetId);
    if (!asset) {
      showToast('That asset is no longer in the library.');
      return;
    }
    try {
      await loadAssetImage(asset);
    } catch {
      showToast(`Could not load ${asset.name} from the asset library.`);
      return;
    }
    const element = makeImageElement(docRef.current, asset, point, studioRef.current);
    history.apply((d) => ({ ...d, elements: [...d.elements, element] }));
    setSelectedId(element.id);
    setCropTargetId(null);
    setImageTick((value) => value + 1);
  };

  const deleteAsset = async (assetId: string) => {
    const asset = assets.find((item) => item.id === assetId);
    if (!asset) return;
    try {
      await deleteAssetById(assetId);
    } catch (error) {
      showToast(error instanceof Error ? error.message : `Could not delete ${asset.name}.`);
      return;
    }
    setAssets((prev) => prev.filter((item) => item.id !== assetId));
    const affected = docRef.current.elements.filter((el) => el.kind === 'image' && el.assetId === assetId).length;
    if (affected > 0) {
      history.apply((d) => ({
        ...d,
        elements: d.elements.filter((el) => !(el.kind === 'image' && el.assetId === assetId)),
      }));
    }
    setImageTick((value) => value + 1);
    showToast(
      affected > 1
        ? `Deleted ${asset.name} and removed ${affected} canvas layers`
        : affected === 1
          ? `Deleted ${asset.name} and removed its canvas layer`
          : `Deleted ${asset.name} from the library`,
    );
  };

  const openCrop = (elementId: string) => {
    const element = docRef.current.elements.find((el) => el.id === elementId);
    if (element && element.kind === 'image') setCropTargetId(elementId);
  };

  // ---------- project / export actions ----------
  const resetProject = () => {
    history.reset(createDefaultDoc(studioRef.current));
    setSelectedId(null);
    setCropTargetId(null);
    setPickerOpen(false);
    setSaveTemplateOpen(false);
    setSidebarOpen(false);
    showToast('Sample project restored');
  };

  const openExport = () => {
    setSidebarOpen(false);
    setCropTargetId(null);
    setPickerOpen(false);
    setSaveTemplateOpen(false);
    setExportOpen(true);
  };

  const changeExportScale = (scale: number) => {
    setExportScale(scale);
    try {
      localStorage.setItem(SCALE_KEY, String(scale));
    } catch {
      /* ignore */
    }
  };

  const handleExported = (result: ExportResult) => {
    setExportOpen(false);
    showToast(`Saved ${result.filename} · ${result.width} × ${result.height} px`);
  };

  // Global shortcuts. Only active on the editor route; text inputs keep their native editing keys.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (route !== 'editor') return;
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (pickerOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setPickerOpen(false);
        }
        return;
      }

      if (saveTemplateOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setSaveTemplateOpen(false);
        }
        return;
      }

      if (cropTargetId) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setCropTargetId(null);
        }
        return;
      }

      if (exportOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setExportOpen(false);
        }
        return;
      }

      if (mod && key === 'e') {
        event.preventDefault();
        setSidebarOpen(false);
        setExportOpen(true);
        return;
      }

      if (sidebarOpen && event.key === 'Escape') {
        setSidebarOpen(false);
        return;
      }

      if (typing) return;

      if (target?.closest?.('.select-menu')) return;

      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) history.redo();
        else history.undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        history.redo();
        return;
      }
      if (mod && key === 'd') {
        event.preventDefault();
        if (selectedId) duplicateElement(selectedId);
        return;
      }

      if (!selectedId) return;

      if (event.key === 'Escape') {
        setSelectedId(null);
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        deleteElement(selectedId);
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        event.preventDefault();
        const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
        const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
        const id = selectedId;
        const { cols, rows } = studioRef.current.grid;
        history.apply(
          (d) => ({
            ...d,
            elements: d.elements.map((el) => {
              if (el.id !== id) return el;
              const limitX = el.kind === 'image' ? cols : cols - 1;
              const limitY = el.kind === 'image' ? rows : rows - 1;
              return {
                ...el,
                x: clamp(Math.round(el.x + dx), 0, limitX),
                y: clamp(Math.round(el.y + dy), 0, limitY),
              } as DesignElement;
            }),
          }),
          `nudge:${id}`,
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---------- designer routes (/edit and /config) ----------
  if (route === 'edit' || route === 'config') {
    return (
      <DesignerApp
        route={route}
        studio={studio}
        configState={configState}
        configError={configError}
        saveState={saveState}
        saveError={saveError}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onNavigate={navigate}
        onChangeStudio={setStudio}
        onRetryLoad={() => {
          void loadConfig();
        }}
        onRetrySave={() => {
          void saveConfigNow();
        }}
      />
    );
  }

  // ---------- editor route (/) ----------
  return (
    <div className="app">
      <Sidebar
        doc={doc}
        format={format}
        palette={palette}
        studio={studio}
        allowedTextColors={allowedColors}
        selectedId={selectedId}
        open={sidebarOpen}
        theme={theme}
        assets={assets}
        assetsState={assetsState}
        assetsError={assetsError}
        assetBusy={assetBusy}
        onClose={() => setSidebarOpen(false)}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onProjectName={applyProjectName}
        onSelect={setSelectedId}
        onFormat={applyFormat}
        onPalette={applyPalette}
        onBackgroundRole={applyBgRole}
        onAddText={addText}
        onPatchElement={patchElement}
        onDeleteElement={deleteElement}
        onDuplicateElement={duplicateElement}
        onOpenCrop={openCrop}
        onReset={resetProject}
        onRefreshAssets={() => {
          void refreshAssets();
        }}
        onUploadFiles={(files) => {
          void handleUploadFiles(files, null);
        }}
        onAddAsset={(assetId) => {
          void addAssetToCanvas(assetId, null);
        }}
        onDeleteAsset={(assetId) => {
          void deleteAsset(assetId);
        }}
        onNavigate={navigate}
      />

      <div className="main">
        <Topbar
          brandName={studio.brand.name}
          name={doc.name}
          format={format}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          sidebarOpen={sidebarOpen}
          onUndo={history.undo}
          onRedo={history.redo}
          onOpenSidebar={() => setSidebarOpen(true)}
          onOpenExport={openExport}
          onOpenTemplates={openTemplatePicker}
          onOpenSaveTemplate={openSaveTemplate}
        />
        <Workspace
          doc={doc}
          studio={studio}
          format={format}
          palette={palette}
          baseColor={baseColor}
          selectedId={selectedId}
          fontTick={fontTick}
          imageTick={imageTick}
          onSelect={setSelectedId}
          onTransient={history.transient}
          onCommit={history.commit}
          onToggleGrid={toggleGrid}
          onToggleSnap={toggleSnap}
          onOpenCrop={openCrop}
          onDropAsset={(assetId, point) => {
            void addAssetToCanvas(assetId, point);
          }}
          onDropFiles={(files, point) => {
            void handleUploadFiles(files, point);
          }}
        />
      </div>

      {pickerOpen ? (
        <TemplatePicker
          templates={templates}
          state={templatesState}
          error={templatesError}
          welcome={pickerWelcome}
          studio={studio}
          fontTick={fontTick}
          imageTick={imageTick}
          onPickTemplate={pickTemplate}
          onPickBlank={pickBlank}
          onPickSample={pickSample}
          onDeleteTemplate={handleDeleteTemplate}
          onRetry={() => {
            void refreshTemplates();
          }}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}

      {saveTemplateOpen ? (
        <SaveTemplateDialog
          doc={doc}
          studio={studio}
          format={format}
          palette={palette}
          baseColor={baseColor}
          fontTick={fontTick}
          imageTick={imageTick}
          onClose={() => setSaveTemplateOpen(false)}
          onSaved={handleTemplateSaved}
        />
      ) : null}

      {cropElement ? (
        <CropDialog
          key={cropElement.id}
          element={cropElement}
          onApply={(crop) => {
            patchElement(cropElement.id, { crop });
            setCropTargetId(null);
          }}
          onClose={() => setCropTargetId(null)}
        />
      ) : null}

      {exportOpen ? (
        <ExportDialog
          doc={doc}
          studio={studio}
          format={format}
          palette={palette}
          baseColor={baseColor}
          initialScale={exportScale}
          fontTick={fontTick}
          onScaleChange={changeExportScale}
          onClose={() => setExportOpen(false)}
          onExported={handleExported}
          onSaveTemplate={openSaveTemplate}
        />
      ) : null}

      {toast ? (
        <div className="toast" role="status" aria-live="polite">
          <span className="toast-icon" aria-hidden="true">
            <Check size={12} strokeWidth={3} />
          </span>
          <span className="toast-text">{toast.text}</span>
        </div>
      ) : null}
    </div>
  );
}
