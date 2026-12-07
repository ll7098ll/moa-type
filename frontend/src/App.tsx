import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Hammer,
  PenTool,
  Plus,
  QrCode,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { api } from './api';
import { AiBridgePanel } from './components/AiBridgePanel';
import { DrawingCanvas } from './components/DrawingCanvas';
import { ExportPanel } from './components/ExportPanel';
import { LivePreviewPanel } from './components/LivePreviewPanel';
import { PaperScannerPanel } from './components/PaperScannerPanel';
import { QrCompanionModal } from './components/QrCompanionModal';
import { SentenceExtractorPanel } from './components/SentenceExtractorPanel';
import type {
  CatalogItem,
  CatalogResponse,
  GlyphRecord,
  HealthInfo,
  ProjectMeta,
  StyleSettings,
} from './types';

type MainTab = 'sentence' | 'draw' | 'scan' | 'export' | 'ai';
type NavMode = 'quick' | 'pro' | 'ascii' | 'override';

export function App() {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectMeta | null>(null);
  const [glyphs, setGlyphs] = useState<Record<string, GlyphRecord>>({});
  const [style, setStyle] = useState<StyleSettings>({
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
  });

  const [mainTab, setMainTab] = useState<MainTab>('sentence');
  const [navMode, setNavMode] = useState<NavMode>('quick');
  const [proFilter, setProFilter] = useState<'all' | 'jamo_L' | 'jamo_V' | 'jamo_T'>('jamo_L');
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [overrideInput, setOverrideInput] = useState('');
  const [revision, setRevision] = useState(0);

  const [showQr, setShowQr] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('나의 첫 손글씨체');
  const [newKo, setNewKo] = useState('내손글씨체');
  const [newEn, setNewEn] = useState('MyHandFont');
  const [newSeedDemo, setNewSeedDemo] = useState(true);
  const [loadingInit, setLoadingInit] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  }, []);

  const loadProjectData = useCallback(async (project: ProjectMeta) => {
    setActiveProject(project);
    setStyle(project.style);
    const g = await api.listGlyphs(project.id);
    setGlyphs(g);
    setRevision((r) => r + 1);
  }, []);

  // Bootstrap app
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const port = window.location.port ? Number(window.location.port) : 8000;
        const [h, cat, projs] = await Promise.all([
          api.getHealth(port),
          api.getCatalog(),
          api.listProjects(),
        ]);
        if (!alive) return;
        setHealth(h);
        setCatalog(cat);
        setProjects(projs);
        if (cat.quick_jamo.length > 0) {
          setSelectedItem(cat.quick_jamo[0]);
        }

        if (projs.length > 0) {
          await loadProjectData(projs[0]);
        } else {
          // Auto-create a ready-to-explore demo project on first launch
          const created = await api.createProject({
            name: '내 손글씨 스타터',
            family_name_ko: '내손글씨체',
            family_name_en: 'MyHandFont',
            author: 'HandFont User',
            seed_demo: true,
          });
          if (!alive) return;
          setProjects([created]);
          await loadProjectData(created);
        }
      } finally {
        if (alive) setLoadingInit(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadProjectData]);

  // Persist style changes debounced
  useEffect(() => {
    if (!activeProject) return;
    const t = window.setTimeout(() => {
      void api.updateProject(activeProject.id, { style });
    }, 600);
    return () => window.clearTimeout(t);
  }, [style, activeProject]);

  const activeNavList: CatalogItem[] = useMemo(() => {
    if (!catalog) return [];
    if (navMode === 'quick') return catalog.quick_jamo;
    if (navMode === 'ascii') return catalog.ascii;
    if (navMode === 'pro') {
      return catalog.pro_jamo.filter((item) => proFilter === 'all' || item.category === proFilter);
    }
    // Direct overrides
    return Object.values(glyphs)
      .filter((g) => g.category === 'hangul_override')
      .map((g) => ({
        key: g.key,
        label: g.label,
        category: g.category,
        hint: `개별 덮어쓰기 '${g.label}'`,
      }));
  }, [catalog, navMode, proFilter, glyphs]);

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

  const handleSaveGlyph = useCallback(
    async (record: GlyphRecord) => {
      if (!activeProject) return;
      const saved = await api.saveGlyph(activeProject.id, record);
      setGlyphs((prev) => ({ ...prev, [saved.key]: saved }));
      setRevision((r) => r + 1);
    },
    [activeProject]
  );

  const handleDeleteGlyph = useCallback(
    async (key: string) => {
      if (!activeProject) return;
      await api.deleteGlyph(activeProject.id, key);
      setGlyphs((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setRevision((r) => r + 1);
    },
    [activeProject]
  );

  const handleSelectCharOverride = useCallback((ch: string) => {
    const cp = ch.codePointAt(0) ?? 0;
    const isHangul = cp >= 0xac00 && cp <= 0xd7a3;
    setMainTab('draw');
    setNavMode(isHangul ? 'override' : 'ascii');
    setSelectedItem({
      key: `char:${ch}`,
      label: ch,
      category: isHangul ? 'hangul_override' : 'ascii',
      hint: isHangul ? `한글 개별 덮어쓰기 '${ch}'` : `문자 '${ch}'`,
    });
  }, []);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await api.createProject({
      name: newName.trim() || '새 손글씨 프로젝트',
      family_name_ko: newKo.trim() || '내손글씨체',
      family_name_en: newEn.trim() || 'MyHandFont',
      author: 'HandFont User',
      seed_demo: newSeedDemo,
    });
    const list = await api.listProjects();
    setProjects(list);
    await loadProjectData(created);
    setShowNewModal(false);
    flash(`'${created.name}' 프로젝트가 생성되었습니다.`);
  };

  const handleSeedMissingDemo = async () => {
    if (!activeProject) return;
    const res = await api.seedDemo(activeProject.id, false);
    const g = await api.listGlyphs(activeProject.id);
    setGlyphs(g);
    setRevision((r) => r + 1);
    flash(`비어 있는 기본 자소 ${res.added}개를 데모 획으로 채웠습니다.`);
  };

  const currentIdx = selectedItem ? activeNavList.findIndex((i) => i.key === selectedItem.key) : -1;

  if (loadingInit) {
    return (
      <div className="min-h-screen flex items-center justify-center text-stone-500 text-sm">
        HandFont Studio 초기화 중...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F3EE]">
      {/* Top Studio Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200 px-4 py-2.5">
        <div className="max-w-[1520px] mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Project Selector */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-stone-900 text-amber-400 flex items-center justify-center font-black text-sm shadow-sm">
                한
              </div>
              <div>
                <h1 className="text-sm font-black tracking-tight text-stone-900 leading-none">
                  HandFont Studio
                </h1>
                <p className="text-[10px] text-stone-500 mt-0.5">
                  내 손글씨 11,172자 폰트 제작기
                </p>
              </div>
            </div>

            <div className="h-6 w-px bg-stone-200 mx-1 hidden sm:block" />

            <select
              value={activeProject?.id ?? ''}
              onChange={(e) => {
                const found = projects.find((p) => p.id === e.target.value);
                if (found) void loadProjectData(found);
              }}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50 text-stone-900 max-w-[190px]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.family_name_ko})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-xs font-semibold text-stone-700 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> 새 프로젝트
            </button>
          </div>

          {/* Main Navigation Tabs */}
          <nav className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl">
            {[
              { id: 'sentence' as const, label: '문장 한 줄로 만들기', icon: Wand2 },
              { id: 'draw' as const, label: '자소·개별 편집', icon: PenTool },
              { id: 'scan' as const, label: '종이 스캔', icon: Camera },
              { id: 'export' as const, label: '빌드 & 내보내기', icon: Hammer },
              { id: 'ai' as const, label: 'AI 브릿지', icon: Sparkles },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMainTab(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  mainTab === id
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSeedMissingDemo}
              title="아직 안 쓴 기본 자소를 데모 손글씨로 채워 바로 미리보기 테스트"
              className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold flex items-center gap-1"
            >
              <Wand2 className="w-3.5 h-3.5" /> 빈 자소 데모 채우기
            </button>
            <button
              type="button"
              onClick={() => setShowQr(true)}
              className="px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" /> 태블릿 QR
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-stone-900 text-amber-50 text-xs font-semibold shadow-lg flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1520px] w-full mx-auto p-4">
        {mainTab === 'sentence' && activeProject && (
          <SentenceExtractorPanel
            projectId={activeProject.id}
            presets={catalog?.sentence_presets ?? []}
            onApplied={async (summary) => {
              const [updatedMeta, g] = await Promise.all([
                api.getProject(activeProject.id),
                api.listGlyphs(activeProject.id),
              ]);
              setActiveProject(updatedMeta);
              setGlyphs(g);
              setRevision((r) => r + 1);
              flash(summary);
              setMainTab('draw');
            }}
          />
        )}

        {mainTab === 'draw' && activeProject && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Sidebar: Glyph Navigator */}
            <aside className="lg:col-span-3 bg-white rounded-2xl border border-stone-200 shadow-sm p-3.5 flex flex-col gap-3">
              {/* Quick Mode Progress Bar */}
              <div className="rounded-xl bg-stone-50 border border-stone-200/80 p-3">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-bold text-stone-800">Quick 11,172자 조합 준비</span>
                  <span className="font-mono font-bold text-amber-700">{quickDoneCount} / 67</span>
                </div>
                <div className="w-full h-2 rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.min(100, (quickDoneCount / 67) * 100)}%` }}
                  />
                </div>
                <p className="text-[10px] text-stone-500 mt-1.5">
                  {quickDoneCount >= 67
                    ? '67개 기본 자소 완료! 현대 한글 11,172자를 즉시 빌드할 수 있습니다.'
                    : '기본 자소 67개만 쓰면 11,172자가 8벌식 규칙으로 자동 조합됩니다.'}
                </p>
              </div>

              {/* Navigator Mode Tabs */}
              <div className="grid grid-cols-2 gap-1 bg-stone-100 p-1 rounded-xl text-[11px] font-bold">
                {(
                  [
                    ['quick', 'Quick 자소 (67)'],
                    ['pro', 'Pro 8벌식 (344)'],
                    ['ascii', '영문·기호 (108)'],
                    ['override', `덮어쓰기 (${overrideKeySet.size})`],
                  ] as const
                ).map(([id, text]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setNavMode(id)}
                    className={`py-1.5 px-2 rounded-lg transition ${
                      navMode === id ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                    }`}
                  >
                    {text}
                  </button>
                ))}
              </div>

              {/* Pro Filter */}
              {navMode === 'pro' && (
                <div className="flex gap-1 text-[11px]">
                  {(
                    [
                      ['jamo_L', '초성 8벌'],
                      ['jamo_V', '중성 4벌'],
                      ['jamo_T', '종성 4벌'],
                    ] as const
                  ).map(([id, text]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setProFilter(id)}
                      className={`flex-1 py-1 rounded-lg border font-semibold ${
                        proFilter === id
                          ? 'bg-stone-900 border-stone-900 text-white'
                          : 'border-stone-200 text-stone-600'
                      }`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              )}

              {/* Direct Override Adder */}
              {navMode === 'override' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const ch = Array.from(overrideInput.trim())[0];
                    if (ch) {
                      handleSelectCharOverride(ch);
                      setOverrideInput('');
                    }
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    value={overrideInput}
                    onChange={(e) => setOverrideInput(e.target.value)}
                    maxLength={2}
                    placeholder="직접 그릴 글자 (예: 궭, 꿈)"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs outline-none focus:border-stone-900"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-bold"
                  >
                    열기
                  </button>
                </form>
              )}

              {/* Glyph Tiles Grid */}
              <div className="grid grid-cols-5 gap-1.5 max-h-[520px] overflow-y-auto pr-1">
                {activeNavList.map((item) => {
                  const rec = glyphs[item.key];
                  const isActive = selectedItem?.key === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      title={item.hint}
                      className={`relative h-12 rounded-xl border flex flex-col items-center justify-center transition ${
                        isActive
                          ? 'bg-stone-900 border-stone-900 text-white ring-2 ring-amber-400'
                          : rec
                          ? 'bg-emerald-50/70 border-emerald-300 text-stone-900 hover:border-stone-500'
                          : 'bg-white border-stone-200 text-stone-600 hover:border-stone-400'
                      }`}
                    >
                      <span className="text-base font-semibold leading-none">{item.label}</span>
                      {item.variant && item.variant !== 'base' && (
                        <span
                          className={`text-[9px] mt-0.5 ${
                            isActive ? 'text-amber-300' : 'text-stone-400'
                          }`}
                        >
                          {item.variant}
                        </span>
                      )}
                      {rec && (
                        <span
                          className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                            rec.source === 'demo' ? 'bg-amber-400' : 'bg-emerald-500'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
                {activeNavList.length === 0 && (
                  <p className="col-span-5 text-center text-xs text-stone-400 py-8">
                    아직 등록된 개별 덮어쓰기 글자가 없습니다. 위 입력창이나 오른쪽 미리보기에서
                    글자를 클릭해 추가하세요.
                  </p>
                )}
              </div>
            </aside>

            {/* Center: Vector Drawing Canvas */}
            <section className="lg:col-span-5">
              {selectedItem && (
                <DrawingCanvas
                  glyphKey={selectedItem.key}
                  label={selectedItem.label}
                  hint={selectedItem.hint}
                  category={selectedItem.category}
                  existing={glyphs[selectedItem.key]}
                  onSave={handleSaveGlyph}
                  onDelete={handleDeleteGlyph}
                  onPrev={
                    currentIdx > 0 ? () => setSelectedItem(activeNavList[currentIdx - 1]) : undefined
                  }
                  onNext={
                    currentIdx >= 0 && currentIdx < activeNavList.length - 1
                      ? () => setSelectedItem(activeNavList[currentIdx + 1])
                      : undefined
                  }
                />
              )}
            </section>

            {/* Right: Live WOFF2 Preview & Style Tuner */}
            <section className="lg:col-span-4">
              <LivePreviewPanel
                projectId={activeProject.id}
                style={style}
                styleDna={activeProject.style_dna}
                revision={revision}
                overrideKeys={overrideKeySet}
                onStyleChange={setStyle}
                onSelectCharOverride={handleSelectCharOverride}
              />
            </section>
          </div>
        )}

        {mainTab === 'scan' && activeProject && (
          <PaperScannerPanel
            projectId={activeProject.id}
            projectName={activeProject.name}
            onImported={async () => {
              const g = await api.listGlyphs(activeProject.id);
              setGlyphs(g);
              setRevision((r) => r + 1);
            }}
          />
        )}

        {mainTab === 'export' && activeProject && (
          <ExportPanel
            project={activeProject}
            style={style}
            onUpdateMeta={async (patch) => {
              const updated = await api.updateProject(activeProject.id, patch);
              setActiveProject(updated);
              setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            }}
            onImportProjectZip={async (f) => {
              const imported = await api.importProjectZip(f);
              const list = await api.listProjects();
              setProjects(list);
              await loadProjectData(imported);
              flash(`'${imported.name}' 프로젝트를 백업에서 복원했습니다.`);
            }}
          />
        )}

        {mainTab === 'ai' && activeProject && (
          <AiBridgePanel
            projectId={activeProject.id}
            onImported={async () => {
              const g = await api.listGlyphs(activeProject.id);
              setGlyphs(g);
              setRevision((r) => r + 1);
            }}
          />
        )}
      </main>

      {/* QR Companion Modal */}
      <QrCompanionModal open={showQr} health={health} onClose={() => setShowQr(false)} />

      {/* New Project Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateProject}
            className="bg-white rounded-2xl border border-stone-200 shadow-xl max-w-md w-full p-6 flex flex-col gap-3.5 text-xs"
          >
            <h2 className="text-base font-bold text-stone-900">새 손글씨 폰트 프로젝트</h2>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-stone-700">프로젝트 이름</span>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="px-3 py-2 rounded-lg border border-stone-300"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-stone-700">한글 폰트명</span>
                <input
                  required
                  value={newKo}
                  onChange={(e) => setNewKo(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-stone-700">영문 패밀리명</span>
                <input
                  required
                  value={newEn}
                  onChange={(e) => setNewEn(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-stone-300"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-stone-700">
              <input
                type="checkbox"
                checked={newSeedDemo}
                onChange={(e) => setNewSeedDemo(e.target.checked)}
                className="accent-stone-900"
              />
              <span>기본 자소 67개 데모 획으로 미리 채워서 시작 (언제든 덮어쓰기 가능)</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold"
              >
                취소
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-bold"
              >
                생성하기
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
