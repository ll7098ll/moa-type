import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, Eye, Grid, RefreshCw, Search, Sparkles, Wand2, X } from 'lucide-react';
import { api } from '../api';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { useStudio } from '../context/StudioContext';
import type { CatalogItem } from '../types';

type NavMode = 'quick' | 'pro' | 'ascii' | 'override';

const CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];
const JUNGSEONG = [
  'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ',
  'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ',
];
const JONGSEONG = [
  '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ',
  'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

function composeSyllable(l: number, v: number, t: number): string {
  return String.fromCodePoint(0xac00 + l * 588 + v * 28 + t);
}

function buildContextSamples(item: CatalogItem | null): string[] {
  if (!item) return ['가나다라', '손글씨 폰트'];
  if (item.category === 'jamo_L') {
    const li = CHOSEONG.indexOf(item.label);
    if (li >= 0) {
      return [
        `${composeSyllable(li, 0, 0)}${composeSyllable(li, 8, 0)}${composeSyllable(li, 9, 0)}`,
        `${composeSyllable(li, 0, 21)} ${composeSyllable(li, 13, 4)} ${composeSyllable(li, 20, 8)}`,
        `${composeSyllable(li, 4, 16)} ${composeSyllable(li, 18, 1)}`,
      ];
    }
  }
  if (item.category === 'jamo_V') {
    const vi = JUNGSEONG.indexOf(item.label);
    if (vi >= 0) {
      return [
        `${composeSyllable(0, vi, 0)}${composeSyllable(2, vi, 0)}${composeSyllable(11, vi, 0)}`,
        `${composeSyllable(6, vi, 21)} ${composeSyllable(9, vi, 4)} ${composeSyllable(18, vi, 8)}`,
      ];
    }
  }
  if (item.category === 'jamo_T') {
    const ti = JONGSEONG.indexOf(item.label);
    if (ti > 0) {
      return [
        `${composeSyllable(0, 0, ti)}${composeSyllable(2, 8, ti)}${composeSyllable(6, 13, ti)}`,
        `${composeSyllable(11, 20, ti)} ${composeSyllable(18, 4, ti)}`,
      ];
    }
  }
  if (item.category === 'hangul_override') {
    return [`${item.label}${item.label} ${item.label}`, `나의 ${item.label} 이야기`, `봄날의 ${item.label}`];
  }
  return [`${item.label}${item.label} MOA Type`, `Test ${item.label} 2026!`];
}

export const GlyphWorkshopPage: React.FC = () => {
  const {
    activeProject,
    catalog,
    glyphs,
    style,
    revision,
    quickDoneCount,
    overrideKeySet,
    saveGlyph,
    deleteGlyph,
    seedMissingDemo,
  } = useStudio();
  const [searchParams, setSearchParams] = useSearchParams();

  const [navMode, setNavMode] = useState<NavMode>('quick');
  const [proFilter, setProFilter] = useState<'all' | 'jamo_L' | 'jamo_V' | 'jamo_T'>('jamo_L');
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [overrideInput, setOverrideInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [zenMode, setZenMode] = useState(false);
  const [tabletPickerOpen, setTabletPickerOpen] = useState(false);

  const ribbonActiveRef = useRef<HTMLButtonElement | null>(null);

  // Live Context Strip state
  const [ctxFontFamily, setCtxFontFamily] = useState<string>('var(--font-serif)');
  const [ctxLatency, setCtxLatency] = useState<number | null>(null);
  const [ctxLoading, setCtxLoading] = useState(false);
  const faceRef = useRef<FontFace | null>(null);

  useEffect(() => {
    const charParam = searchParams.get('char');
    if (charParam) {
      const ch = Array.from(charParam.trim())[0];
      if (ch) {
        const cp = ch.codePointAt(0) ?? 0;
        const isHangul = cp >= 0xac00 && cp <= 0xd7a3;
        setNavMode(isHangul ? 'override' : 'ascii');
        setSelectedItem({
          key: `char:${ch}`,
          label: ch,
          category: isHangul ? 'hangul_override' : 'ascii',
          hint: isHangul ? `한글 개별 덮어쓰기 ‘${ch}’` : `문자 ‘${ch}’`,
        });
        setSearchParams({}, { replace: true });
        return;
      }
    }
    if (!selectedItem && catalog && catalog.quick_jamo.length > 0) {
      setSelectedItem(catalog.quick_jamo[0]);
    }
  }, [searchParams, setSearchParams, catalog, selectedItem]);

  // Keep active glyph centered in the tablet horizontal ribbon
  useEffect(() => {
    ribbonActiveRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [selectedItem?.key, navMode]);

  const activeNavList: CatalogItem[] = useMemo(() => {
    if (!catalog) return [];
    let baseList: CatalogItem[];
    if (navMode === 'quick') baseList = catalog.quick_jamo;
    else if (navMode === 'ascii') baseList = catalog.ascii;
    else if (navMode === 'pro') {
      baseList = catalog.pro_jamo.filter((item) => proFilter === 'all' || item.category === proFilter);
    } else {
      baseList = Object.values(glyphs)
        .filter((g) => g.category === 'hangul_override')
        .map((g) => ({
          key: g.key,
          label: g.label,
          category: g.category,
          hint: `개별 덮어쓰기 ‘${g.label}’`,
        }));
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (it) => it.label.toLowerCase().includes(q) || it.hint.toLowerCase().includes(q)
    );
  }, [catalog, navMode, proFilter, glyphs, searchQuery]);

  const currentIdx = selectedItem ? activeNavList.findIndex((i) => i.key === selectedItem.key) : -1;
  const contextSamples = useMemo(() => buildContextSamples(selectedItem), [selectedItem]);
  const contextText = contextSamples.join('\n');

  useEffect(() => {
    if (!activeProject || !contextText.trim()) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCtxLoading(true);
      const t0 = performance.now();
      try {
        const buf = await api.fetchPreviewWoff2(activeProject.id, contextText, style);
        if (cancelled) return;
        const dyn = `MoaTypeCtx_${Date.now()}`;
        const face = new FontFace(dyn, buf);
        await face.load();
        if (cancelled) return;
        document.fonts.add(face);
        if (faceRef.current) document.fonts.delete(faceRef.current);
        faceRef.current = face;
        setCtxFontFamily(`"${dyn}", sans-serif`);
        setCtxLatency(Math.round(performance.now() - t0));
      } catch {
        // keep fallback
      } finally {
        if (!cancelled) setCtxLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeProject, contextText, style, revision]);

  const openDirectOverride = (ch: string) => {
    const cp = ch.codePointAt(0) ?? 0;
    const isHangul = cp >= 0xac00 && cp <= 0xd7a3;
    setNavMode(isHangul ? 'override' : 'ascii');
    setSelectedItem({
      key: `char:${ch}`,
      label: ch,
      category: isHangul ? 'hangul_override' : 'ascii',
      hint: isHangul ? `한글 개별 덮어쓰기 ‘${ch}’` : `문자 ‘${ch}’`,
    });
  };

  if (!activeProject) return null;
  const base = `/studio/${encodeURIComponent(activeProject.id)}`;

  // Shared Glyph Picker Content (used in Desktop left sidebar AND Tablet bottom sheet)
  const renderPickerContent = (onPickClose?: () => void) => (
    <div className="flex flex-col gap-3">
      {/* Progress */}
      <div className="rounded-xl bg-paper border border-hairline p-3">
        <div className="flex items-center justify-between text-[11px] mb-1.5">
          <span className="font-bold text-ink-2">Quick 67자소 진행</span>
          <span className="font-mono font-bold text-vermilion tabular-nums">
            {quickDoneCount} / 67
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-surface-muted overflow-hidden">
          <div
            className={`h-full transition-all ${
              quickDoneCount >= 67 ? 'bg-jade' : 'bg-vermilion'
            }`}
            style={{ width: `${Math.min(100, (quickDoneCount / 67) * 100)}%` }}
          />
        </div>
      </div>

      {/* Category Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1 bg-paper p-1 rounded-xl border border-hairline text-[11px] font-bold">
        {(
          [
            ['quick', 'Quick (67)'],
            ['pro', 'Pro 8벌 (344)'],
            ['ascii', '영문·기호'],
            ['override', `덮어쓰기 (${overrideKeySet.size})`],
          ] as const
        ).map(([id, text]) => (
          <button
            key={id}
            type="button"
            onClick={() => setNavMode(id)}
            className={`py-2 px-2 rounded-lg transition cursor-pointer ${
              navMode === id ? 'bg-ink text-white shadow-2xs' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {text}
          </button>
        ))}
      </div>

      {/* Pro Sub-Filter */}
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
              className={`flex-1 py-2 rounded-lg border font-semibold cursor-pointer transition ${
                proFilter === id
                  ? 'bg-vermilion-soft border-vermilion/40 text-vermilion'
                  : 'border-hairline text-ink-2 hover:border-ink/40'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {/* Direct Override Input OR Search */}
      {navMode === 'override' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const ch = Array.from(overrideInput.trim())[0];
            if (ch) {
              openDirectOverride(ch);
              setOverrideInput('');
              onPickClose?.();
            }
          }}
          className="flex gap-1.5"
        >
          <input
            value={overrideInput}
            onChange={(e) => setOverrideInput(e.target.value)}
            maxLength={2}
            placeholder="직접 그릴 글자 (예: 꿈, 궭)"
            className="flex-1 px-3 py-2 rounded-xl border border-hairline bg-paper text-xs outline-none focus:border-ink"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-ink text-white text-xs font-bold cursor-pointer"
          >
            열기
          </button>
        </form>
      ) : (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-ink-3 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="자소·문자 빠른 찾기..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-hairline bg-paper text-xs outline-none focus:border-ink"
          />
        </div>
      )}

      {/* Glyph Tiles */}
      <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-5 gap-1.5 max-h-[45vh] lg:max-h-[470px] overflow-y-auto pr-1">
        {activeNavList.map((item) => {
          const rec = glyphs[item.key];
          const isActive = selectedItem?.key === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setSelectedItem(item);
                onPickClose?.();
              }}
              title={item.hint}
              className={`relative h-12 rounded-xl border flex flex-col items-center justify-center transition cursor-pointer ${
                isActive
                  ? 'bg-ink border-ink text-white ring-2 ring-vermilion/50'
                  : rec
                  ? 'bg-jade-soft/55 border-jade/35 text-ink hover:border-ink'
                  : 'bg-paper/60 border-hairline text-ink-2 hover:border-ink/45'
              }`}
            >
              <span className="text-base font-semibold leading-none">{item.label}</span>
              {item.variant && item.variant !== 'base' && (
                <span
                  className={`text-[8.5px] font-mono mt-0.5 ${
                    isActive ? 'text-blue-200' : 'text-ink-3'
                  }`}
                >
                  {item.variant}
                </span>
              )}
              {rec && (
                <span
                  className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                    rec.source === 'demo' ? 'bg-ochre' : 'bg-jade'
                  }`}
                />
              )}
            </button>
          );
        })}
        {activeNavList.length === 0 && (
          <p className="col-span-full text-center text-xs text-ink-3 py-8 leading-relaxed">
            표시할 글자가 없습니다. 위 입력창이나 라이브 시편실에서 글자를 클릭해 추가하세요.
          </p>
        )}
      </div>

      {/* Source Legend */}
      <div className="pt-2 border-t border-hairline flex items-center justify-between text-[10.5px] text-ink-3">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-jade" /> 내 손글씨
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-ochre" /> 데모 시드
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full border border-hairline bg-paper" /> 미작성
        </span>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-3.5 lg:gap-4">
      {/* Slim Header (Desktop shows subtitle; Tablet keeps ultra-compact so canvas stays above the fold!) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-lg font-bold text-ink">자소·글자 공방</h1>
          <p className="hidden lg:block text-xs text-ink-3">
            자소 한 획을 고치면 우측 문맥 조합 미리보기에 즉시 반영됩니다. (단축키{' '}
            <kbd className="font-mono px-1 rounded bg-surface border border-hairline">←</kbd>{' '}
            <kbd className="font-mono px-1 rounded bg-surface border border-hairline">→</kbd> ·{' '}
            <kbd className="font-mono px-1 rounded bg-surface border border-hairline">Ctrl+Z</kbd>)
          </p>
        </div>
        <div className="flex items-center gap-2">
          {quickDoneCount < 67 && (
            <button
              type="button"
              onClick={() => void seedMissingDemo()}
              className="min-h-[36px] px-3 rounded-xl border border-ochre/35 bg-ochre-soft text-ochre text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" /> 데모 채우기
            </button>
          )}
          <Link
            to={`${base}/playground`}
            className="min-h-[36px] px-3.5 rounded-xl bg-ink hover:bg-obsidian text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            <Eye className="w-3.5 h-3.5 text-vermilion" /> 시편실 보기
          </Link>
        </div>
      </div>

      {/* TABLET PORTRAIT / MOBILE (< lg): Compact Single-Row Horizontal Glyph Ribbon + Full Picker Button */}
      {!zenMode && (
        <div className="lg:hidden bg-surface rounded-2xl border border-hairline p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  ['quick', 'Quick 67'],
                  ['pro', 'Pro 8벌'],
                  ['ascii', '영문'],
                  ['override', `덮어쓰기 ${overrideKeySet.size}`],
                ] as const
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setNavMode(id)}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    navMode === id
                      ? 'bg-ink text-white'
                      : 'bg-paper text-ink-2 border border-hairline'
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setTabletPickerOpen(true)}
              className="shrink-0 min-h-[34px] px-3 rounded-xl bg-vermilion-soft border border-vermilion/30 text-vermilion text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Grid className="w-3.5 h-3.5" /> 전체 글자표
            </button>
          </div>

          {/* Horizontally Scrollable 48px Touch Glyph Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {activeNavList.map((item) => {
              const rec = glyphs[item.key];
              const isActive = selectedItem?.key === item.key;
              return (
                <button
                  key={item.key}
                  ref={isActive ? ribbonActiveRef : undefined}
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  className={`relative shrink-0 w-12 h-12 rounded-xl border flex flex-col items-center justify-center transition cursor-pointer ${
                    isActive
                      ? 'bg-ink border-ink text-white ring-2 ring-vermilion/50'
                      : rec
                      ? 'bg-jade-soft/55 border-jade/35 text-ink'
                      : 'bg-paper border-hairline text-ink-2'
                  }`}
                >
                  <span className="text-base font-bold leading-none">{item.label}</span>
                  {item.variant && item.variant !== 'base' && (
                    <span className={`text-[8px] font-mono mt-0.5 ${isActive ? 'text-blue-200' : 'text-ink-3'}`}>
                      {item.variant}
                    </span>
                  )}
                  {rec && (
                    <span
                      className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                        rec.source === 'demo' ? 'bg-ochre' : 'bg-jade'
                      }`}
                    />
                  )}
                </button>
              );
            })}
            {activeNavList.length === 0 && (
              <button
                type="button"
                onClick={() => setTabletPickerOpen(true)}
                className="text-xs text-vermilion font-semibold py-2 px-3 cursor-pointer"
              >
                + 전체 글자표에서 덮어쓰기 글자 추가하기
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Layout: Canvas FIRST on Tablet Portrait, 3-Column on Desktop */}
      <div className={`grid grid-cols-1 gap-4 lg:gap-5 items-start ${zenMode ? '' : 'lg:grid-cols-12'}`}>
        {/* Desktop Only Left Sidebar */}
        {!zenMode && (
          <aside className="hidden lg:flex lg:col-span-3 bg-surface rounded-2xl border border-hairline p-4 flex-col">
            {renderPickerContent()}
          </aside>
        )}

        {/* Center (FIRST on tablet portrait!): Precision Drawing Canvas */}
        <section className={zenMode ? 'max-w-3xl mx-auto w-full' : 'lg:col-span-6'}>
          {selectedItem && (
            <DrawingCanvas
              glyphKey={selectedItem.key}
              label={selectedItem.label}
              hint={selectedItem.hint}
              category={selectedItem.category}
              existing={glyphs[selectedItem.key]}
              zenMode={zenMode}
              onToggleZen={() => setZenMode((z) => !z)}
              onSave={saveGlyph}
              onDelete={deleteGlyph}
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

        {/* Right / Bottom: Live Contextual Word Preview Strip (Compact Horizontal on Tablet!) */}
        {!zenMode && (
          <aside className="lg:col-span-3 flex flex-col gap-3.5">
            <div className="bg-surface rounded-2xl border border-hairline p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-vermilion" /> 문맥 조합 미리보기 (‘{selectedItem?.label}’)
                </span>
                {ctxLoading ? (
                  <RefreshCw className="w-3 h-3 text-vermilion animate-spin" />
                ) : ctxLatency !== null ? (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-jade-soft text-jade">
                    {ctxLatency}ms
                  </span>
                ) : null}
              </div>

              <div className="rounded-xl paper-grid border border-hairline p-3.5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5 lg:min-h-[180px] items-center">
                {contextSamples.map((line, i) => (
                  <div
                    key={i}
                    style={{
                      fontFamily: ctxFontFamily,
                      fontSize: i === 0 ? '32px' : '26px',
                      lineHeight: 1.35,
                    }}
                    className="text-ink tracking-normal break-words text-center lg:text-left"
                  >
                    {line}
                  </div>
                ))}
              </div>

              <Link
                to={`${base}/playground`}
                className="w-full py-2.5 px-3 rounded-xl bg-paper hover:bg-surface-muted border border-hairline text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 transition"
              >
                넓은 라이브 시편실에서 튜닝 <ArrowRight className="w-3.5 h-3.5 text-vermilion" />
              </Link>
            </div>

            <div className="hidden lg:block bg-paper rounded-2xl border border-hairline p-4 text-[11px] text-ink-2 leading-relaxed">
              <div className="font-bold text-ink mb-1">💡 개별 글자 덮어쓰기 팁</div>
              자소 조합으로 만들어진 글자 중 유독 어색한 글자(예: <code>궭</code>, <code>꿈</code>)만
              <strong> 덮어쓰기 탭</strong>이나 <strong>⌘K</strong>에 1글자를 입력해 직접 그려두면,
              전체 11,172자 빌드 시 해당 글자만 내 직접 필기로 우선 대체됩니다.
            </div>
          </aside>
        )}
      </div>

      {/* Tablet / Mobile Full Glyph Sheet Modal */}
      {tabletPickerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-obsidian/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setTabletPickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl border border-hairline p-5 pb-safe shadow-2xl animate-fade-up max-h-[84vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-hairline">
              <span className="text-sm font-bold text-ink">전체 글자표 선택</span>
              <button
                type="button"
                onClick={() => setTabletPickerOpen(false)}
                className="p-2 rounded-xl hover:bg-surface-muted text-ink-2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderPickerContent(() => setTabletPickerOpen(false))}
          </div>
        </div>
      )}
    </div>
  );
};
