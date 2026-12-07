import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type {
  CatalogResponse,
  GlyphRecord,
  ProjectMeta,
  StrokeData,
  StyleSettings,
} from '../types';

export const DEFAULT_STYLE: StyleSettings = {
  stroke_weight: 0,
  slant_deg: 0,
  tracking: 0,
  line_height: 1.35,
  jitter: 0,
  jamo_scale: 1.0,
  use_style_dna: true,
  proportional_hangul: true,
  auto_kerning: true,
  enable_calt: true,
};

export interface SentenceBoxDraft {
  strokes: StrokeData[];
  roles?: string[];
}

export interface SentenceDraftState {
  presetId: string;
  activeLineIdx: number;
  activeCharIdx: number;
  boxMap: Record<string, SentenceBoxDraft>;
  customTexts: Record<string, string>;
}

interface StudioContextValue {
  bootstrapping: boolean;
  catalog: CatalogResponse | null;
  projects: ProjectMeta[];
  activeProject: ProjectMeta | null;
  projectLoading: boolean;
  glyphs: Record<string, GlyphRecord>;
  style: StyleSettings;
  revision: number;
  quickDoneCount: number;
  overrideKeySet: Set<string>;
  toast: string | null;
  showQr: boolean;
  showNewModal: boolean;
  showCmdPalette: boolean;
  setShowQr: (v: boolean) => void;
  setShowNewModal: (v: boolean) => void;
  setShowCmdPalette: (v: boolean) => void;
  flash: (msg: string) => void;
  refreshProjects: () => Promise<ProjectMeta[]>;
  ensureDefaultProject: () => Promise<ProjectMeta>;
  loadProjectById: (projectId: string) => Promise<ProjectMeta | null>;
  reloadActiveProject: () => Promise<void>;
  setStyle: React.Dispatch<React.SetStateAction<StyleSettings>>;
  updateProjectMeta: (patch: Partial<ProjectMeta>) => Promise<ProjectMeta | null>;
  saveGlyph: (record: GlyphRecord) => Promise<void>;
  deleteGlyph: (key: string) => Promise<void>;
  seedMissingDemo: () => Promise<number>;
  createProject: (payload: {
    name: string;
    family_name_ko: string;
    family_name_en: string;
    author: string;
    seed_demo: boolean;
  }) => Promise<ProjectMeta>;
  deleteProject: (projectId: string) => Promise<void>;
  importProjectZip: (file: File) => Promise<ProjectMeta>;
  getSentenceDraft: (projectId: string) => SentenceDraftState | null;
  saveSentenceDraft: (projectId: string, draft: SentenceDraftState) => void;
  clearSentenceDraft: (projectId: string) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

const DRAFT_STORAGE_PREFIX = 'handfont_sentence_draft_v2_';

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectMeta | null>(null);
  const [projectLoading, setProjectLoading] = useState(false);
  const [glyphs, setGlyphs] = useState<Record<string, GlyphRecord>>({});
  const [style, setStyle] = useState<StyleSettings>(DEFAULT_STYLE);
  const [revision, setRevision] = useState(0);

  const [toast, setToast] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showCmdPalette, setShowCmdPalette] = useState(false);

  const draftMapRef = useRef<Record<string, SentenceDraftState>>({});
  const activeProjectIdRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const refreshProjects = useCallback(async () => {
    const list = await api.listProjects();
    setProjects(list);
    return list;
  }, []);

  // Initial bootstrap (catalog + project list, auto-create starter if empty)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [cat, projs] = await Promise.all([api.getCatalog(), api.listProjects()]);
        if (!alive) return;
        setCatalog(cat);
        if (projs.length > 0) {
          setProjects(projs);
        } else {
          const created = await api.createProject({
            name: '내 손글씨 스타터',
            family_name_ko: '내손글씨체',
            family_name_en: 'MoaHandFont',
            author: 'MOA Type User',
            seed_demo: true,
          });
          if (!alive) return;
          setProjects([created]);
        }
      } catch (err) {
        console.error('Bootstrap error:', err);
      } finally {
        if (alive) setBootstrapping(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCmdPalette((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadProjectById = useCallback(async (projectId: string): Promise<ProjectMeta | null> => {
    if (activeProjectIdRef.current === projectId && activeProject?.id === projectId) {
      return activeProject;
    }
    setProjectLoading(true);
    try {
      const [meta, g] = await Promise.all([
        api.getProject(projectId),
        api.listGlyphs(projectId),
      ]);
      activeProjectIdRef.current = meta.id;
      setActiveProject(meta);
      setStyle(meta.style ?? DEFAULT_STYLE);
      setGlyphs(g);
      setRevision((r) => r + 1);
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === meta.id);
        return exists ? prev.map((p) => (p.id === meta.id ? { ...meta, glyph_count: Object.keys(g).length } : p)) : [meta, ...prev];
      });
      return meta;
    } catch {
      return null;
    } finally {
      setProjectLoading(false);
    }
  }, [activeProject]);

  const reloadActiveProject = useCallback(async () => {
    const pid = activeProjectIdRef.current;
    if (!pid) return;
    const [meta, g] = await Promise.all([api.getProject(pid), api.listGlyphs(pid)]);
    setActiveProject(meta);
    setGlyphs(g);
    setRevision((r) => r + 1);
    setProjects((prev) =>
      prev.map((p) => (p.id === meta.id ? { ...meta, glyph_count: Object.keys(g).length } : p))
    );
  }, []);

  const ensureDefaultProject = useCallback(async (): Promise<ProjectMeta> => {
    if (activeProject) return activeProject;
    const list = projects.length > 0 ? projects : await api.listProjects();
    if (list.length > 0) {
      setProjects(list);
      const loaded = await loadProjectById(list[0].id);
      if (loaded) return loaded;
    }
    const created = await api.createProject({
      name: '내 손글씨 스타터',
      family_name_ko: '내손글씨체',
      family_name_en: 'MoaHandFont',
      author: 'MOA Type User',
      seed_demo: true,
    });
    setProjects([created]);
    await loadProjectById(created.id);
    return created;
  }, [activeProject, projects, loadProjectById]);

  // Persist style changes debounced
  const styleInitRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeProject) return;
    if (styleInitRef.current !== activeProject.id) {
      styleInitRef.current = activeProject.id;
      return;
    }
    const pid = activeProject.id;
    const timer = window.setTimeout(() => {
      void api.updateProject(pid, { style });
    }, 550);
    return () => window.clearTimeout(timer);
  }, [style, activeProject]);

  const updateProjectMeta = useCallback(
    async (patch: Partial<ProjectMeta>) => {
      if (!activeProject) return null;
      const updated = await api.updateProject(activeProject.id, patch);
      setActiveProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
      return updated;
    },
    [activeProject]
  );

  const saveGlyph = useCallback(
    async (record: GlyphRecord) => {
      if (!activeProject) return;
      const saved = await api.saveGlyph(activeProject.id, record);
      setGlyphs((prev) => {
        const next = { ...prev, [saved.key]: saved };
        setProjects((plist) =>
          plist.map((p) =>
            p.id === activeProject.id ? { ...p, glyph_count: Object.keys(next).length } : p
          )
        );
        return next;
      });
      setRevision((r) => r + 1);
    },
    [activeProject]
  );

  const deleteGlyph = useCallback(
    async (key: string) => {
      if (!activeProject) return;
      await api.deleteGlyph(activeProject.id, key);
      setGlyphs((prev) => {
        const next = { ...prev };
        delete next[key];
        setProjects((plist) =>
          plist.map((p) =>
            p.id === activeProject.id ? { ...p, glyph_count: Object.keys(next).length } : p
          )
        );
        return next;
      });
      setRevision((r) => r + 1);
    },
    [activeProject]
  );

  const seedMissingDemo = useCallback(async () => {
    if (!activeProject) return 0;
    const res = await api.seedDemo(activeProject.id, false);
    const g = await api.listGlyphs(activeProject.id);
    setGlyphs(g);
    setRevision((r) => r + 1);
    setProjects((plist) =>
      plist.map((p) =>
        p.id === activeProject.id ? { ...p, glyph_count: Object.keys(g).length } : p
      )
    );
    flash(`비어 있는 기본 자소 ${res.added}개를 데모 획으로 채웠습니다.`);
    return res.added;
  }, [activeProject, flash]);

  const createProject = useCallback(
    async (payload: {
      name: string;
      family_name_ko: string;
      family_name_en: string;
      author: string;
      seed_demo: boolean;
    }) => {
      const created = await api.createProject(payload);
      const list = await api.listProjects();
      setProjects(list);
      activeProjectIdRef.current = null;
      await loadProjectById(created.id);
      flash(`'${created.name}' 서체 프로젝트가 생성되었습니다.`);
      return created;
    },
    [loadProjectById, flash]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      await api.deleteProject(projectId);
      const list = await api.listProjects();
      setProjects(list);
      if (activeProjectIdRef.current === projectId) {
        activeProjectIdRef.current = null;
        setActiveProject(null);
        setGlyphs({});
      }
      flash('프로젝트가 삭제되었습니다.');
    },
    [flash]
  );

  const importProjectZip = useCallback(
    async (file: File) => {
      const imported = await api.importProjectZip(file);
      const list = await api.listProjects();
      setProjects(list);
      activeProjectIdRef.current = null;
      await loadProjectById(imported.id);
      flash(`'${imported.name}' 프로젝트를 백업에서 복원했습니다.`);
      return imported;
    },
    [loadProjectById, flash]
  );

  // Persistent sentence drafts (in-memory + localStorage fallback so navigating pages never loses strokes!)
  const getSentenceDraft = useCallback((projectId: string): SentenceDraftState | null => {
    if (draftMapRef.current[projectId]) {
      return draftMapRef.current[projectId];
    }
    try {
      const raw = localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${projectId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as SentenceDraftState;
        draftMapRef.current[projectId] = parsed;
        return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  }, []);

  const saveSentenceDraft = useCallback((projectId: string, draft: SentenceDraftState) => {
    draftMapRef.current[projectId] = draft;
    try {
      localStorage.setItem(`${DRAFT_STORAGE_PREFIX}${projectId}`, JSON.stringify(draft));
    } catch {
      // Ignore quota exceeded on very large drafts; in-memory ref still preserves during session
    }
  }, []);

  const clearSentenceDraft = useCallback((projectId: string) => {
    delete draftMapRef.current[projectId];
    try {
      localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${projectId}`);
    } catch {
      // ignore
    }
  }, []);

  const quickDoneCount = useMemo(() => {
    if (!catalog) return 0;
    return catalog.quick_jamo.filter((it) => Boolean(glyphs[it.key])).length;
  }, [catalog, glyphs]);

  const overrideKeySet = useMemo(() => {
    const s = new Set<string>();
    for (const g of Object.values(glyphs)) {
      if (g.category === 'hangul_override') s.add(g.key);
    }
    return s;
  }, [glyphs]);

  const value: StudioContextValue = {
    bootstrapping,
    catalog,
    projects,
    activeProject,
    projectLoading,
    glyphs,
    style,
    revision,
    quickDoneCount,
    overrideKeySet,
    toast,
    showQr,
    showNewModal,
    showCmdPalette,
    setShowQr,
    setShowNewModal,
    setShowCmdPalette,
    flash,
    refreshProjects,
    ensureDefaultProject,
    loadProjectById,
    reloadActiveProject,
    setStyle,
    updateProjectMeta,
    saveGlyph,
    deleteGlyph,
    seedMissingDemo,
    createProject,
    deleteProject,
    importProjectZip,
    getSentenceDraft,
    saveSentenceDraft,
    clearSentenceDraft,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
