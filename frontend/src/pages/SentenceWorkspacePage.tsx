import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { getStroke } from 'perfect-freehand';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eraser,
  Hand,
  PenTool,
  RefreshCw,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { api } from '../api';
import { type SentenceBoxDraft, useStudio } from '../context/StudioContext';
import type {
  SentenceExtractResponse,
  SentenceLine,
  SentencePreset,
  StrokeData,
} from '../types';

const ROLE_STYLE: Record<string, { color: string; bg: string; label: string }> = {
  L: { color: '#2554FF', bg: 'bg-cobalt-soft text-cobalt border-cobalt/30', label: '초성' },
  V: { color: '#FF5C28', bg: 'bg-ochre-soft text-ochre border-ochre/30', label: '중성' },
  T: { color: '#0D9488', bg: 'bg-jade-soft text-jade border-jade/30', label: '종성' },
  CHAR: { color: '#111318', bg: 'bg-surface-muted text-ink border-hairline', label: '문자' },
};

const PEN_PRESETS = [
  { label: '세필', size: 28 },
  { label: '기본', size: 40 },
  { label: '굵게', size: 58 },
] as const;

const FALLBACK_LINES: SentenceLine[] = [
  {
    id: 'ko_core',
    step: 1,
    title: '1줄 · 한글 핵심 20자',
    text: '다람쥐 헌 쳇바퀴에 타고파 푸른 별빛 유자향 요정',
    script: 'hangul',
    tip: '평소 쓰던 자연스러운 속도와 크기로 써 주세요.',
  },
];

function pointsToSvgPath(points: number[][]): string {
  if (!points.length) return '';
  const d: string[] = [`M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`];
  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const mx = ((p0[0] + p1[0]) / 2).toFixed(1);
    const my = ((p0[1] + p1[1]) / 2).toFixed(1);
    d.push(`Q ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} ${mx} ${my}`);
  }
  d.push('Z');
  return d.join(' ');
}

function strokeToOutline(points: number[][], size: number, thinning: number): number[][] {
  return getStroke(points, {
    size,
    thinning,
    smoothing: 0.55,
    streamline: 0.5,
    simulatePressure: points.every((p) => p[2] === 0.5 || p[2] === 0),
  });
}

function hasBatchim(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  if (cp < 0xac00 || cp > 0xd7a3) return false;
  return (cp - 0xac00) % 28 !== 0;
}

function resolveLinesFromPreset(preset?: SentencePreset): SentenceLine[] {
  if (!preset) return FALLBACK_LINES;
  if (preset.lines && preset.lines.length > 0) return preset.lines;
  return [
    {
      id: preset.id,
      step: 1,
      title: preset.title,
      text: preset.text,
      script: 'hangul',
      tip: preset.description,
    },
  ];
}

export const SentenceWorkspacePage: React.FC = () => {
  const {
    activeProject,
    catalog,
    reloadActiveProject,
    flash,
    getSentenceDraft,
    saveSentenceDraft,
  } = useStudio();
  const navigate = useNavigate();

  const presets = useMemo(() => catalog?.sentence_presets ?? [], [catalog]);
  const projectId = activeProject?.id ?? '';

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    presets[0]?.id ?? 'golden_5line'
  );
  const [lines, setLines] = useState<SentenceLine[]>(() => resolveLinesFromPreset(presets[0]));
  const [activeLineIdx, setActiveLineIdx] = useState(0);
  const [activeCharIdx, setActiveCharIdx] = useState(0);
  const [boxMap, setBoxMap] = useState<Record<string, SentenceBoxDraft>>({});
  const [editingLineText, setEditingLineText] = useState(false);

  const [activePoints, setActivePoints] = useState<number[][] | null>(null);
  const [penSize, setPenSize] = useState(40);
  const [thinning, setThinning] = useState(0.42);
  const [penOnly, setPenOnly] = useState(false);
  const [saveOverrides, setSaveOverrides] = useState(true);
  const [applyStyleDna, setApplyStyleDna] = useState(true);

  const [extracting, setExtracting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [extractResult, setExtractResult] = useState<SentenceExtractResponse | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const hydratedForRef = useRef<string>('');
  const autoPenDetectedRef = useRef(false);
  const activeTileRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!projectId || presets.length === 0) return;
    if (hydratedForRef.current === projectId) return;
    hydratedForRef.current = projectId;

    const saved = getSentenceDraft(projectId);
    if (saved) {
      const targetPreset = presets.find((p) => p.id === saved.presetId) ?? presets[0];
      const baseLines = resolveLinesFromPreset(targetPreset).map((l) =>
        saved.customTexts[l.id] ? { ...l, text: saved.customTexts[l.id] } : l
      );
      setSelectedPresetId(targetPreset?.id ?? saved.presetId);
      setLines(baseLines);
      setActiveLineIdx(saved.activeLineIdx);
      setActiveCharIdx(saved.activeCharIdx);
      setBoxMap(saved.boxMap ?? {});
      if (Object.values(saved.boxMap ?? {}).some((b) => b.strokes.length > 0)) {
        setRestoredDraftBanner(true);
      }
    } else {
      const first = presets[0];
      setSelectedPresetId(first?.id ?? 'golden_5line');
      setLines(resolveLinesFromPreset(first));
      setActiveLineIdx(0);
      setActiveCharIdx(0);
      setBoxMap({});
    }
  }, [projectId, presets, getSentenceDraft]);

  useEffect(() => {
    if (!projectId || hydratedForRef.current !== projectId) return;
    const customTexts: Record<string, string> = {};
    lines.forEach((l) => {
      customTexts[l.id] = l.text;
    });
    saveSentenceDraft(projectId, {
      presetId: selectedPresetId,
      activeLineIdx,
      activeCharIdx,
      boxMap,
      customTexts,
    });
  }, [projectId, selectedPresetId, activeLineIdx, activeCharIdx, boxMap, lines, saveSentenceDraft]);

  // Keep current character centered in horizontal manuscript ribbon on tablet
  useEffect(() => {
    activeTileRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeLineIdx, activeCharIdx]);

  const switchPreset = (preset: SentencePreset) => {
    setSelectedPresetId(preset.id);
    setLines(resolveLinesFromPreset(preset));
    setActiveLineIdx(0);
    setActiveCharIdx(0);
    setBoxMap({});
    setExtractResult(null);
    setStatusMsg(null);
    setRestoredDraftBanner(false);
  };

  const lineCharLists = useMemo(
    () => lines.map((l) => Array.from(l.text).filter((ch) => ch.trim().length > 0)),
    [lines]
  );

  const safeLineIdx = Math.min(activeLineIdx, Math.max(0, lines.length - 1));
  const currentLine = lines[safeLineIdx] ?? FALLBACK_LINES[0];
  const currentChars = lineCharLists[safeLineIdx] ?? [];
  const safeCharIdx = Math.min(activeCharIdx, Math.max(0, currentChars.length - 1));
  const currentChar = currentChars[safeCharIdx] ?? '';
  const currentBoxKey = `${safeLineIdx}:${safeCharIdx}`;
  const currentBox = boxMap[currentBoxKey] ?? { strokes: [] };

  const totalSlots = useMemo(
    () => lineCharLists.reduce((acc, arr) => acc + arr.length, 0),
    [lineCharLists]
  );

  const writtenTotal = useMemo(() => {
    let cnt = 0;
    lineCharLists.forEach((arr, li) => {
      arr.forEach((_, ci) => {
        if ((boxMap[`${li}:${ci}`]?.strokes.length ?? 0) > 0) cnt++;
      });
    });
    return cnt;
  }, [lineCharLists, boxMap]);

  const handleNextChar = useCallback(() => {
    if (safeCharIdx < currentChars.length - 1) {
      setActiveCharIdx(safeCharIdx + 1);
    } else if (safeLineIdx < lines.length - 1) {
      setActiveLineIdx(safeLineIdx + 1);
      setActiveCharIdx(0);
    }
  }, [safeCharIdx, currentChars.length, safeLineIdx, lines.length]);

  const handlePrevChar = useCallback(() => {
    if (safeCharIdx > 0) {
      setActiveCharIdx(safeCharIdx - 1);
    } else if (safeLineIdx > 0) {
      const prevLen = lineCharLists[safeLineIdx - 1]?.length ?? 1;
      setActiveLineIdx(safeLineIdx - 1);
      setActiveCharIdx(Math.max(0, prevLen - 1));
    }
  }, [safeCharIdx, safeLineIdx, lineCharLists]);

  const handleUndo = useCallback(() => {
    setBoxMap((prev) => {
      const prevBox = prev[currentBoxKey];
      if (!prevBox || prevBox.strokes.length === 0) return prev;
      return {
        ...prev,
        [currentBoxKey]: { strokes: prevBox.strokes.slice(0, -1), roles: undefined },
      };
    });
  }, [currentBoxKey]);

  const handleClearBox = () => {
    setBoxMap((prev) => ({ ...prev, [currentBoxKey]: { strokes: [], roles: undefined } }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextChar();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevChar();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleNextChar, handlePrevChar, handleUndo]);

  const toCoords = (e: React.PointerEvent<SVGSVGElement>): [number, number, number] => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(1000, ((e.clientX - rect.left) / rect.width) * 1000));
    const y = Math.max(0, Math.min(1000, ((e.clientY - rect.top) / rect.height) * 1000));
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return [Number(x.toFixed(1)), Number(y.toFixed(1)), Number(pressure.toFixed(2))];
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.pointerType === 'pen' && !autoPenDetectedRef.current) {
      autoPenDetectedRef.current = true;
      setPenOnly(true);
    }
    if (penOnly && e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActivePoints([toCoords(e)]);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activePoints) return;
    if (penOnly && e.pointerType === 'touch') return;
    setActivePoints((prev) => (prev ? [...prev, toCoords(e)] : [toCoords(e)]));
  };

  const onPointerUp = () => {
    if (!activePoints || activePoints.length === 0) return;
    const outline = strokeToOutline(activePoints, penSize, thinning);
    const stroke: StrokeData = {
      points: activePoints,
      contours:
        outline.length >= 3
          ? [outline.map(([x, y]) => [Number(x.toFixed(1)), Number(y.toFixed(1))])]
          : [],
      size: penSize,
      thinning,
      smoothing: 0.55,
      streamline: 0.5,
    };
    setBoxMap((prev) => {
      const prevBox = prev[currentBoxKey] ?? { strokes: [] };
      return {
        ...prev,
        [currentBoxKey]: { strokes: [...prevBox.strokes, stroke], roles: undefined },
      };
    });
    setActivePoints(null);
  };

  const buildPayloadAndKeys = () => {
    const items: { char: string; strokes: StrokeData[]; roles?: string[] }[] = [];
    const keys: string[] = [];
    lineCharLists.forEach((arr, li) => {
      arr.forEach((ch, ci) => {
        const k = `${li}:${ci}`;
        const box = boxMap[k];
        items.push({
          char: ch,
          strokes: box?.strokes ?? [],
          roles: box?.roles,
        });
        keys.push(k);
      });
    });
    return { items, keys };
  };

  const handleExtractPreview = async () => {
    if (!projectId || writtenTotal === 0) {
      setError('먼저 원고지 패드에 글자를 하나 이상 써 주세요.');
      return;
    }
    setExtracting(true);
    setError(null);
    setStatusMsg(null);
    try {
      const { items, keys } = buildPayloadAndKeys();
      const res = await api.extractSentence(projectId, items);
      setExtractResult(res);
      setBoxMap((prev) => {
        const next = { ...prev };
        res.syllables.forEach((syl, idx) => {
          const k = keys[idx];
          if (next[k]?.strokes.length) {
            next[k] = { ...next[k], roles: syl.roles };
          }
        });
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '자소·필체 DNA 분석 실패');
    } finally {
      setExtracting(false);
    }
  };

  const handleToggleStrokeRole = (strokeIndex: number) => {
    const ch = currentChar;
    const cycle = hasBatchim(ch) ? ['L', 'V', 'T'] : ['L', 'V'];
    setBoxMap((prev) => {
      const box = prev[currentBoxKey];
      if (!box) return prev;
      const roles =
        box.roles && box.roles.length === box.strokes.length
          ? [...box.roles]
          : box.strokes.map(() => 'L');
      const cur = roles[strokeIndex] ?? 'L';
      roles[strokeIndex] = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
      return { ...prev, [currentBoxKey]: { ...box, roles } };
    });
  };

  const handleApplyToProject = async () => {
    if (!projectId || writtenTotal === 0) {
      setError('먼저 문장을 작성해 주세요.');
      return;
    }
    setApplying(true);
    setError(null);
    try {
      const { items } = buildPayloadAndKeys();
      const res = await api.applySentence(projectId, items, saveOverrides, applyStyleDna);
      const cov = res.coverage_summary;
      const summary = `한글 ${cov.covered_total}/67자소(문맥벌 +${cov.pro_contextual_extracted}) · 영문 ${
        cov.latin_lower + cov.latin_upper
      }/52 · 숫자 ${cov.digits}/10 · 필체 DNA 반영 완료!`;
      setStatusMsg(summary);
      await reloadActiveProject();
      flash(summary);
      navigate(`/studio/${encodeURIComponent(projectId)}/playground`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '프로젝트 적용 실패');
    } finally {
      setApplying(false);
    }
  };

  const activeSvgD = useMemo(() => {
    if (!activePoints) return '';
    return pointsToSvgPath(strokeToOutline(activePoints, penSize, thinning));
  }, [activePoints, penSize, thinning]);

  if (!activeProject) return null;

  return (
    <div className="flex flex-col gap-3.5 lg:gap-4">
      {/* Compact Header + 5-Step Bar (Optimized height for Tablet Portrait!) */}
      <div className="bg-surface rounded-2xl border border-hairline p-3.5 sm:p-4 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-base sm:text-lg font-bold text-ink">문장 작성실</h1>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-vermilion-soft text-vermilion font-bold">
              GOLDEN 5-LINE
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Compact Preset Select on Tablet/Mobile, Pills on Desktop */}
            <select
              value={selectedPresetId}
              onChange={(e) => {
                const found = presets.find((p) => p.id === e.target.value);
                if (found) switchPreset(found);
              }}
              aria-label="문장 프리셋 선택"
              className="lg:hidden text-xs font-semibold px-2.5 py-1.5 rounded-xl border border-hairline bg-paper text-ink outline-none"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>

            <div className="hidden lg:flex items-center gap-1 bg-paper p-1 rounded-xl border border-hairline">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => switchPreset(p)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    selectedPresetId === p.id
                      ? 'bg-ink text-white shadow-2xs'
                      : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {p.title}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-paper border border-hairline text-xs shrink-0">
              <span className="text-ink-3 font-medium">작성</span>
              <span className="font-mono font-bold text-vermilion tabular-nums">
                {writtenTotal}/{totalSlots}
              </span>
            </div>
          </div>
        </div>

        {restoredDraftBanner && (
          <div className="px-3 py-1.5 rounded-lg bg-jade-soft text-jade text-[11px] font-medium flex items-center justify-between">
            <span>이전에 작성하던 문장 초안을 자동으로 복원했습니다.</span>
            <button
              type="button"
              onClick={() => setRestoredDraftBanner(false)}
              className="underline text-[10.5px] cursor-pointer"
            >
              닫기
            </button>
          </div>
        )}

        {/* 5-Line Horizontal Stepper (Single clean row on Tablet Portrait!) */}
        {lines.length > 1 && (
          <div className="flex sm:grid sm:grid-cols-5 gap-1.5 overflow-x-auto no-scrollbar">
            {lines.map((line, li) => {
              const lChars = lineCharLists[li] ?? [];
              const done = lChars.filter(
                (_, ci) => (boxMap[`${li}:${ci}`]?.strokes.length ?? 0) > 0
              ).length;
              const isCur = li === safeLineIdx;
              const complete = done === lChars.length && lChars.length > 0;
              return (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => {
                    setActiveLineIdx(li);
                    setActiveCharIdx(0);
                  }}
                  className={`shrink-0 min-w-[116px] sm:min-w-0 px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer ${
                    isCur
                      ? 'border-ink bg-ink text-white'
                      : complete
                      ? 'border-jade/40 bg-jade-soft/60 text-ink'
                      : 'border-hairline bg-paper/60 text-ink hover:border-ink/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                    <span className={isCur ? 'text-blue-300' : 'text-ink-3'}>0{line.step}단계</span>
                    <span className="tabular-nums">
                      {done}/{lChars.length}
                    </span>
                  </div>
                  <div
                    className={`text-[11.5px] font-semibold truncate mt-0.5 ${
                      isCur ? 'text-white' : 'text-ink'
                    }`}
                  >
                    {line.title.replace(/^\d줄 · /, '')}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main 2-Pane Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* LEFT (7 cols): Focused Tablet-First Writing Stage */}
        <section className="lg:col-span-7 bg-surface rounded-2xl border border-hairline p-4 sm:p-5 flex flex-col gap-3.5">
          {/* Active Char Header + 44px Ergonomic Prev/Next */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-obsidian text-white flex items-center justify-center font-display text-2xl font-bold shrink-0">
                {currentChar}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-ink">
                    ‘{currentChar}’ ({safeCharIdx + 1}/{currentChars.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingLineText((v) => !v)}
                    className="text-[11px] text-ink-3 hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> 예문 수정
                  </button>
                </div>
                <p className="text-[11px] text-ink-3 mt-0.5 truncate">
                  {currentLine.script === 'hangul'
                    ? '초성 → 중성 → 종성 순서대로 자연스럽게 써 주세요.'
                    : '주황색 BASELINE 선에 맞춰 써 주세요.'}
                  {penOnly && <span className="text-vermilion font-semibold ml-1.5">· 팜 리젝션 ON</span>}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={safeLineIdx === 0 && safeCharIdx === 0}
                onClick={handlePrevChar}
                className="min-h-[42px] px-3.5 rounded-xl border border-hairline hover:bg-surface-muted text-xs font-bold text-ink-2 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer active:scale-95 transition"
              >
                <ChevronLeft className="w-4 h-4" /> 이전
              </button>
              <button
                type="button"
                disabled={safeLineIdx === lines.length - 1 && safeCharIdx === currentChars.length - 1}
                onClick={handleNextChar}
                className="min-h-[42px] px-4 rounded-xl bg-ink hover:bg-obsidian text-white text-xs font-bold disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer active:scale-95 transition"
              >
                다음 글자 <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {editingLineText && (
            <div className="flex items-center gap-2 bg-paper px-3 py-2 rounded-xl border border-hairline text-xs">
              <span className="font-semibold text-ink-2 shrink-0">예문:</span>
              <input
                value={currentLine.text}
                onChange={(e) => {
                  const nextText = e.target.value;
                  setLines((prev) =>
                    prev.map((l, idx) => (idx === safeLineIdx ? { ...l, text: nextText } : l))
                  );
                  setActiveCharIdx(0);
                }}
                className="flex-1 bg-surface px-2.5 py-1.5 rounded-lg border border-hairline outline-none focus:border-ink"
              />
            </div>
          )}

          {/* Single-Row Horizontal Auto-Centering Manuscript Strip (Saves huge vertical space on Tablet!) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {currentChars.map((ch, ci) => {
              const box = boxMap[`${safeLineIdx}:${ci}`];
              const drawn = (box?.strokes.length ?? 0) > 0;
              const isSelected = ci === safeCharIdx;
              return (
                <button
                  key={`${safeLineIdx}-${ci}-${ch}`}
                  ref={isSelected ? activeTileRef : undefined}
                  type="button"
                  onClick={() => setActiveCharIdx(ci)}
                  className={`relative shrink-0 w-12 h-14 rounded-xl border transition flex flex-col items-center justify-between p-1 cursor-pointer ${
                    isSelected
                      ? 'border-ink bg-vermilion-soft ring-2 ring-vermilion/45'
                      : drawn
                      ? 'border-jade/50 bg-jade-soft/45 hover:border-ink'
                      : 'border-hairline bg-paper/60 hover:border-ink/40'
                  }`}
                >
                  <span className="text-[9.5px] font-bold text-ink-3 leading-none">{ch}</span>
                  {drawn ? (
                    <svg viewBox="0 0 1000 1000" className="w-8 h-8">
                      {box!.strokes.map((s, si) => {
                        const role = box!.roles?.[si];
                        const fill = role ? ROLE_STYLE[role]?.color ?? '#111318' : '#111318';
                        return s.contours.map((c, cidx) => (
                          <path key={`${si}-${cidx}`} d={pointsToSvgPath(c)} fill={fill} />
                        ));
                      })}
                    </svg>
                  ) : (
                    <span className="text-sm text-ink-3/40 font-light">{ch}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tactile Writing Surface — Large & Comfortable on Tablet Portrait */}
          <div className="relative w-full max-w-[520px] lg:max-w-[440px] mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-hairline shadow-inner paper-grid">
            <svg
              ref={svgRef}
              viewBox="0 0 1000 1000"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="w-full h-full touch-draw-surface cursor-crosshair"
            >
              <line x1="500" y1="0" x2="500" y2="1000" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="10 10" />
              <line x1="0" y1="500" x2="1000" y2="500" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="10 10" />
              <line x1="0" y1="160" x2="1000" y2="160" stroke="#2554FF" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="6 6" />
              {currentLine.script === 'latin_lower' && (
                <line x1="0" y1="410" x2="1000" y2="410" stroke="#8B5CF6" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="6 6" />
              )}
              <line x1="0" y1="850" x2="1000" y2="850" stroke="#FF5C28" strokeOpacity="0.65" strokeWidth="2.5" strokeDasharray="8 6" />
              <rect x="95" y="100" width="790" height="780" fill="none" stroke="#DCE1EB" strokeWidth="2" rx="16" />
              <text
                x="500"
                y="540"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="620"
                fill="#111318"
                fillOpacity="0.075"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {currentChar}
              </text>
              {currentBox.strokes.map((s, si) => {
                const role = currentBox.roles?.[si];
                const fill = role ? ROLE_STYLE[role]?.color ?? '#111318' : '#111318';
                return s.contours.map((c, ci) => (
                  <path key={`${si}-${ci}`} d={pointsToSvgPath(c)} fill={fill} />
                ));
              })}
              {activeSvgD && <path d={activeSvgD} fill="#111318" opacity="0.92" />}
            </svg>
          </div>

          {/* Tablet-Friendly Floating Pen Dock (with 1-tap Presets & Palm Rejection) */}
          <div className="mx-auto w-full max-w-[520px] flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-obsidian text-white text-xs shadow-md">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPenOnly((p) => !p)}
                title="Apple Pencil / S-Pen 전용 모드 (손바닥 터치 무시)"
                className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                  penOnly ? 'bg-vermilion text-white' : 'bg-white/10 text-stone-300'
                }`}
              >
                {penOnly ? <PenTool className="w-3.5 h-3.5" /> : <Hand className="w-3.5 h-3.5" />}
                <span>{penOnly ? '펜 전용' : '손+펜'}</span>
              </button>

              <div className="flex items-center gap-0.5 bg-white/10 p-0.5 rounded-lg">
                {PEN_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setPenSize(p.size)}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      Math.abs(penSize - p.size) <= 4
                        ? 'bg-vermilion text-white'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="hidden sm:flex items-center gap-1.5">
                <span className="text-stone-400 text-[11px]">필압</span>
                <input
                  type="range"
                  min={0}
                  max={0.8}
                  step={0.05}
                  value={thinning}
                  onChange={(e) => setThinning(Number(e.target.value))}
                  className="w-16 atelier-range"
                />
              </label>
              <button
                type="button"
                onClick={handleUndo}
                disabled={currentBox.strokes.length === 0}
                className="min-w-[38px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 inline-flex items-center justify-center transition cursor-pointer"
                title="획 취소 (Ctrl+Z)"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleClearBox}
                disabled={currentBox.strokes.length === 0}
                className="min-h-[36px] px-2.5 rounded-xl bg-white/10 hover:bg-rose-500/85 disabled:opacity-30 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" /> 지우기
              </button>
            </div>
          </div>

          {/* Stroke Role Fine-Tuner (visible after analysis) */}
          {currentBox.strokes.length > 0 && currentBox.roles && currentLine.script === 'hangul' && (
            <div className="bg-paper rounded-xl border border-hairline p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-ink">획별 자소 자동 분리 (클릭해 수정)</span>
                <span className="flex items-center gap-2 text-[10px]">
                  <span className="text-cobalt font-bold">● 초성</span>
                  <span className="text-ochre font-bold">● 중성</span>
                  <span className="text-jade font-bold">● 종성</span>
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {currentBox.roles.map((role, si) => {
                  const st = ROLE_STYLE[role] ?? ROLE_STYLE.CHAR;
                  return (
                    <button
                      key={si}
                      type="button"
                      onClick={() => handleToggleStrokeRole(si)}
                      className={`min-h-[34px] px-3 rounded-lg border text-[11px] font-bold transition cursor-pointer ${st.bg}`}
                    >
                      획 #{si + 1}: {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT (5 cols on Desktop) / BOTTOM Card (on Tablet Portrait): DNA Analysis & 1-Click Apply */}
        <aside className="lg:col-span-5 bg-surface rounded-2xl border border-hairline p-5 flex flex-col gap-4 lg:sticky lg:top-[70px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-vermilion" />
              <h2 className="text-sm font-bold text-ink">필체 DNA 분석 &amp; 반영</h2>
            </div>
            <button
              type="button"
              onClick={handleExtractPreview}
              disabled={extracting || writtenTotal === 0}
              className="min-h-[38px] px-3.5 rounded-xl bg-ink hover:bg-obsidian text-white text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${extracting ? 'animate-spin' : ''}`} />
              미리 분석하기
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {error}
            </div>
          )}

          {statusMsg && (
            <div className="p-3 rounded-xl bg-jade-soft border border-jade/30 text-jade text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMsg}
            </div>
          )}

          {extractResult ? (
            <div className="flex flex-col gap-3.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 text-center">
                <div className="p-3 rounded-xl bg-cobalt-soft/70 border border-cobalt/20">
                  <div className="text-[10.5px] text-cobalt font-semibold">한글 67자소</div>
                  <div className="text-xl font-black text-ink font-mono tabular-nums mt-0.5">
                    {extractResult.coverage_summary.covered_total}/67
                  </div>
                  <div className="text-[10px] text-ink-2">
                    문맥벌 +{extractResult.coverage_summary.pro_contextual_extracted}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-paper border border-hairline">
                  <div className="text-[10.5px] text-ink-2 font-semibold">영문 대·소문자</div>
                  <div className="text-xl font-black text-ink font-mono tabular-nums mt-0.5">
                    {extractResult.coverage_summary.latin_lower +
                      extractResult.coverage_summary.latin_upper}
                    /52
                  </div>
                  <div className="text-[10px] text-ink-3">
                    a-z {extractResult.coverage_summary.latin_lower} · A-Z{' '}
                    {extractResult.coverage_summary.latin_upper}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-ochre-soft/70 border border-ochre/20">
                  <div className="text-[10.5px] text-ochre font-semibold">숫자 · 기호</div>
                  <div className="text-xl font-black text-ink font-mono tabular-nums mt-0.5">
                    {extractResult.coverage_summary.digits + extractResult.coverage_summary.punct}/22
                  </div>
                  <div className="text-[10px] text-ink-2">
                    숫자 {extractResult.coverage_summary.digits}/10
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-jade-soft/70 border border-jade/20">
                  <div className="text-[10.5px] text-jade font-semibold">calt 변형 캡처</div>
                  <div className="text-xl font-black text-ink font-mono tabular-nums mt-0.5">
                    {extractResult.coverage_summary.alternates_captured}
                  </div>
                  <div className="text-[10px] text-ink-2">반복 자연변화</div>
                </div>
              </div>

              {extractResult.style_dna.calibrated && (
                <div className="rounded-xl bg-obsidian text-white p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5 text-blue-300">
                      <Activity className="w-4 h-4" /> 측정된 내 필체 DNA
                    </span>
                    <span className="text-[10px] font-mono text-stone-400">
                      {extractResult.style_dna.sample_count}자 분석
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                    <div className="bg-white/5 rounded-lg p-2">
                      <div className="text-[10px] text-stone-400">종횡비</div>
                      <div className="font-bold mt-0.5">
                        {extractResult.style_dna.aspect_ratio.toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-white/5 rounded-lg p-2">
                      <div className="text-[10px] text-stone-400">여백밀도</div>
                      <div className="font-bold mt-0.5">
                        {Math.round(extractResult.style_dna.fill_scale * 100)}%
                      </div>
                    </div>
                    <div className="bg-white/5 rounded-lg p-2">
                      <div className="text-[10px] text-stone-400">기울기</div>
                      <div className="font-bold mt-0.5">
                        {extractResult.style_dna.baseline_slope_deg > 0 ? '+' : ''}
                        {extractResult.style_dna.baseline_slope_deg.toFixed(1)}°
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="text-[11px] font-semibold text-ink-2 mb-1.5">
                  추출된 자소·글자 미리보기 (파랑: 직접 / 주황: 파생 합성)
                </div>
                <div className="grid grid-cols-7 sm:grid-cols-10 lg:grid-cols-7 gap-1.5 max-h-[168px] overflow-y-auto pr-1">
                  {[
                    ...Object.values(extractResult.direct_records).map((r) => ({ ...r, kind: 'direct' })),
                    ...Object.values(extractResult.synthesized_records).map((r) => ({ ...r, kind: 'synth' })),
                  ]
                    .slice(0, 42)
                    .map((rec) => (
                      <div
                        key={rec.key}
                        title={`${rec.label} (${rec.kind === 'direct' ? '직접 추출' : '파생 합성'})`}
                        className={`p-1 rounded-lg border flex flex-col items-center ${
                          rec.kind === 'direct'
                            ? 'bg-cobalt-soft/50 border-cobalt/25'
                            : 'bg-ochre-soft/50 border-ochre/25'
                        }`}
                      >
                        <span className="text-[9.5px] font-bold text-ink-2">{rec.label}</span>
                        <svg viewBox="0 0 1000 1000" className="w-6 h-6">
                          {rec.strokes.map((s, si) =>
                            s.contours.map((c, ci) => (
                              <path key={`${si}-${ci}`} d={pointsToSvgPath(c)} fill="#111318" />
                            ))
                          )}
                        </svg>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-paper border border-hairline p-4 text-xs text-ink-2 leading-relaxed flex flex-col gap-1.5">
              <div className="font-bold text-ink flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-vermilion" /> 태블릿 필기 팁
              </div>
              <p>
                Apple Pencil · S-Pen으로 첫 획을 쓰면 <strong>팜 리젝션(펜 전용)</strong>이 자동으로 켜져
                손바닥을 화면에 대고 편하게 쓸 수 있습니다. 1단계만 써도 바로 11,172자 한글이 조합됩니다.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2 border-t border-hairline text-xs text-ink-2">
            <label className="flex items-center gap-2 cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={applyStyleDna}
                onChange={(e) => setApplyStyleDna(e.target.checked)}
                className="accent-ink w-4 h-4"
              />
              <span>개인 필체 DNA(종횡비·크기·기울기)를 프로젝트에 자동 적용</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={saveOverrides}
                onChange={(e) => setSaveOverrides(e.target.checked)}
                className="accent-ink w-4 h-4"
              />
              <span>내가 직접 쓴 문장 글자를 개별 덮어쓰기(Override)로 우선 보존</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleApplyToProject}
            disabled={applying || writtenTotal === 0}
            className="w-full min-h-[46px] px-4 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white font-bold text-xs shadow-sm disabled:opacity-40 inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {applying ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> 자소 · 필체 DNA 반영 중...
              </>
            ) : (
              <>
                <span>프로젝트에 반영하고 라이브 시편실로 이동</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </aside>
      </div>
    </div>
  );
};
