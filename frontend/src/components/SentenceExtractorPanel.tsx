import React, { useMemo, useRef, useState } from 'react';
import { getStroke } from 'perfect-freehand';
import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  RefreshCw,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { api } from '../api';
import type {
  SentenceExtractResponse,
  SentenceLine,
  SentencePreset,
  StrokeData,
} from '../types';

interface SentenceExtractorPanelProps {
  projectId: string;
  presets: SentencePreset[];
  onApplied: (summaryText: string) => Promise<void>;
}

interface BoxState {
  strokes: StrokeData[];
  roles?: string[];
}

const ROLE_STYLE: Record<string, { color: string; bg: string; label: string }> = {
  L: { color: '#2563EB', bg: 'bg-blue-100 text-blue-800 border-blue-300', label: '초성' },
  V: { color: '#EA580C', bg: 'bg-orange-100 text-orange-800 border-orange-300', label: '중성' },
  T: { color: '#059669', bg: 'bg-emerald-100 text-emerald-800 border-emerald-300', label: '종성' },
  CHAR: { color: '#1C1917', bg: 'bg-stone-200 text-stone-800 border-stone-300', label: '문자' },
};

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

export const SentenceExtractorPanel: React.FC<SentenceExtractorPanelProps> = ({
  projectId,
  presets,
  onApplied,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    presets[0]?.id ?? 'golden_5line'
  );
  const activePreset = useMemo(
    () => presets.find((p) => p.id === selectedPresetId) ?? presets[0],
    [presets, selectedPresetId]
  );

  const [lines, setLines] = useState<SentenceLine[]>(
    activePreset?.lines?.length ? activePreset.lines : FALLBACK_LINES
  );
  const [activeLineIdx, setActiveLineIdx] = useState(0);
  const [boxMap, setBoxMap] = useState<Record<string, BoxState>>({});
  const [activeCharIdx, setActiveCharIdx] = useState(0);

  const [activePoints, setActivePoints] = useState<number[][] | null>(null);
  const [penSize, setPenSize] = useState(40);
  const [thinning, setThinning] = useState(0.42);
  const [saveOverrides, setSaveOverrides] = useState(true);
  const [applyStyleDna, setApplyStyleDna] = useState(true);

  const [extracting, setExtracting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [extractResult, setExtractResult] = useState<SentenceExtractResponse | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const switchPreset = (preset: SentencePreset) => {
    setSelectedPresetId(preset.id);
    const nextLines =
      preset.lines && preset.lines.length > 0
        ? preset.lines
        : [
            {
              id: preset.id,
              step: 1,
              title: preset.title,
              text: preset.text,
              script: 'hangul' as const,
              tip: preset.description,
            },
          ];
    setLines(nextLines);
    setActiveLineIdx(0);
    setActiveCharIdx(0);
    setBoxMap({});
    setExtractResult(null);
    setStatusMsg(null);
  };

  // Flatten all lines into indexed slots for seamless multi-line extraction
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

  const toCoords = (e: React.PointerEvent<SVGSVGElement>): [number, number, number] => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(1000, ((e.clientX - rect.left) / rect.width) * 1000));
    const y = Math.max(0, Math.min(1000, ((e.clientY - rect.top) / rect.height) * 1000));
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return [Number(x.toFixed(1)), Number(y.toFixed(1)), Number(pressure.toFixed(2))];
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActivePoints([toCoords(e)]);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activePoints) return;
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

  const handleUndo = () => {
    setBoxMap((prev) => {
      const prevBox = prev[currentBoxKey];
      if (!prevBox || prevBox.strokes.length === 0) return prev;
      return {
        ...prev,
        [currentBoxKey]: { strokes: prevBox.strokes.slice(0, -1), roles: undefined },
      };
    });
  };

  const handleClearBox = () => {
    setBoxMap((prev) => ({ ...prev, [currentBoxKey]: { strokes: [], roles: undefined } }));
  };

  const handleNextChar = () => {
    if (safeCharIdx < currentChars.length - 1) {
      setActiveCharIdx(safeCharIdx + 1);
    } else if (safeLineIdx < lines.length - 1) {
      setActiveLineIdx(safeLineIdx + 1);
      setActiveCharIdx(0);
    }
  };

  const handlePrevChar = () => {
    if (safeCharIdx > 0) {
      setActiveCharIdx(safeCharIdx - 1);
    } else if (safeLineIdx > 0) {
      const prevLen = lineCharLists[safeLineIdx - 1]?.length ?? 1;
      setActiveLineIdx(safeLineIdx - 1);
      setActiveCharIdx(Math.max(0, prevLen - 1));
    }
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
    if (writtenTotal === 0) {
      setError('먼저 위 문장의 글자를 하나 이상 써 주세요.');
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
    if (writtenTotal === 0) {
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
      await onApplied(summary);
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

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-4">
      {/* Top Banner + Preset & 5-Line Stepper */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full mb-1">
              <Sparkles className="w-3.5 h-3.5" /> v2.0 골든 5줄 · 한글·영문·숫자·필체 DNA 통합 추출
            </div>
            <h2 className="text-base font-bold text-stone-900">
              자연스러운 문장으로 쓰면 한글 11,172자 + 영문 + 숫자 + 나만의 필체 비율까지 완성
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              한글 문맥별 다중벌 자소, 영문 대·소문자, 숫자·기호, 반복 글자 OpenType{' '}
              <code>calt</code> 변형, 그리고 개인 비율·기울기 <strong>Style DNA</strong>를 한 번에
              추출합니다.
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs font-bold text-stone-800">
              전체 작성 진행{' '}
              <span className="font-mono text-amber-700">
                {writtenTotal} / {totalSlots}자
              </span>
            </div>
            <div className="w-44 h-2 rounded-full bg-stone-200 overflow-hidden mt-1">
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${totalSlots ? (writtenTotal / totalSlots) * 100 : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Mode Presets */}
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => switchPreset(p)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                selectedPresetId === p.id
                  ? 'bg-stone-900 border-stone-900 text-white'
                  : 'bg-stone-50 border-stone-200 text-stone-700 hover:border-stone-400'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>

        {/* 5-Line Stepper Bar */}
        {lines.length > 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            {lines.map((line, li) => {
              const lChars = lineCharLists[li] ?? [];
              const done = lChars.filter(
                (_, ci) => (boxMap[`${li}:${ci}`]?.strokes.length ?? 0) > 0
              ).length;
              const isCur = li === safeLineIdx;
              return (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => {
                    setActiveLineIdx(li);
                    setActiveCharIdx(0);
                  }}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    isCur
                      ? 'border-stone-900 bg-amber-50/80 ring-1 ring-stone-900'
                      : done === lChars.length && lChars.length > 0
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-stone-200 bg-stone-50 hover:border-stone-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-stone-900">
                    <span>{line.step}단계</span>
                    <span className="font-mono text-[10px] text-amber-800">
                      {done}/{lChars.length}
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-600 truncate mt-0.5">
                    {line.title.replace(/^\d줄 · /, '')}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Line Editable Text */}
        <div className="flex flex-wrap items-center gap-2 text-xs bg-stone-50 px-3 py-2 rounded-xl border border-stone-200">
          <span className="font-bold text-stone-800 shrink-0">{currentLine.title}:</span>
          <input
            value={currentLine.text}
            onChange={(e) => {
              const nextText = e.target.value;
              setLines((prev) =>
                prev.map((l, idx) => (idx === safeLineIdx ? { ...l, text: nextText } : l))
              );
              setActiveCharIdx(0);
            }}
            className="flex-1 bg-white px-2.5 py-1 rounded-lg border border-stone-300 outline-none focus:border-stone-900 font-medium"
          />
          <span className="text-[11px] text-stone-500">{currentLine.tip}</span>
        </div>

        {/* Manuscript Strip for Active Line */}
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {currentChars.map((ch, ci) => {
            const box = boxMap[`${safeLineIdx}:${ci}`];
            const drawn = (box?.strokes.length ?? 0) > 0;
            const isSelected = ci === safeCharIdx;
            return (
              <button
                key={`${safeLineIdx}-${ci}-${ch}`}
                type="button"
                onClick={() => setActiveCharIdx(ci)}
                className={`relative w-12 h-14 rounded-xl border transition flex flex-col items-center justify-between p-1 ${
                  isSelected
                    ? 'border-stone-900 bg-amber-50 ring-2 ring-amber-400'
                    : drawn
                    ? 'border-emerald-300 bg-emerald-50/40 hover:border-stone-500'
                    : 'border-stone-200 bg-white hover:border-stone-400'
                }`}
              >
                <span className="text-[10px] font-bold text-stone-500 leading-none">{ch}</span>
                {drawn ? (
                  <svg viewBox="0 0 1000 1000" className="w-9 h-9">
                    {box!.strokes.map((s, si) => {
                      const role = box!.roles?.[si];
                      const fill = role ? ROLE_STYLE[role]?.color ?? '#1C1917' : '#1C1917';
                      return s.contours.map((c, cidx) => (
                        <path key={`${si}-${cidx}`} d={pointsToSvgPath(c)} fill={fill} />
                      ));
                    })}
                  </svg>
                ) : (
                  <span className="text-base text-stone-300 font-light">{ch}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Writing Pad + Style DNA & Extraction Dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Active Char Canvas */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200 shadow-sm p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-xl bg-stone-900 text-amber-50 flex items-center justify-center text-2xl font-bold">
                {currentChar}
              </div>
              <div>
                <div className="text-sm font-bold text-stone-900">
                  {safeCharIdx + 1} / {currentChars.length}번째 — ‘{currentChar}’
                </div>
                <div className="text-[11px] text-stone-500">
                  {currentLine.script === 'hangul'
                    ? '초성 → 중성 → 종성 순서대로 자연스럽게 써 주세요.'
                    : '주황색 BASELINE 선에 맞춰 평소 영문·숫자 필체로 써 주세요.'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safeLineIdx === 0 && safeCharIdx === 0}
                onClick={handlePrevChar}
                className="px-2.5 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-xs disabled:opacity-40 flex items-center gap-0.5"
              >
                <ChevronLeft className="w-4 h-4" /> 이전
              </button>
              <button
                type="button"
                disabled={safeLineIdx === lines.length - 1 && safeCharIdx === currentChars.length - 1}
                onClick={handleNextChar}
                className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold disabled:opacity-40 flex items-center gap-0.5"
              >
                다음 글자 <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-stone-50 rounded-xl border border-stone-200/80 text-xs">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 font-medium text-stone-700">
                <span>펜 굵기</span>
                <input
                  type="range"
                  min={18}
                  max={80}
                  value={penSize}
                  onChange={(e) => setPenSize(Number(e.target.value))}
                  className="w-20 accent-stone-900"
                />
              </label>
              <label className="flex items-center gap-1.5 font-medium text-stone-700">
                <span>필압</span>
                <input
                  type="range"
                  min={0}
                  max={0.8}
                  step={0.05}
                  value={thinning}
                  onChange={(e) => setThinning(Number(e.target.value))}
                  className="w-16 accent-stone-900"
                />
              </label>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={currentBox.strokes.length === 0}
                className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 disabled:opacity-40"
                title="획 취소"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClearBox}
                disabled={currentBox.strokes.length === 0}
                className="px-2 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-40 flex items-center gap-1"
              >
                <Eraser className="w-3.5 h-3.5" /> 지우기
              </button>
            </div>
          </div>

          <div className="relative w-full max-w-[390px] mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-stone-300 shadow-inner paper-grid">
            <svg
              ref={svgRef}
              viewBox="0 0 1000 1000"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="w-full h-full touch-draw-surface cursor-crosshair"
            >
              <line x1="500" y1="0" x2="500" y2="1000" stroke="#D6D3D1" strokeWidth="2" strokeDasharray="10 10" />
              <line x1="0" y1="500" x2="1000" y2="500" stroke="#D6D3D1" strokeWidth="2" strokeDasharray="10 10" />
              <line x1="0" y1="160" x2="1000" y2="160" stroke="#93C5FD" strokeWidth="2" strokeDasharray="6 6" />
              {currentLine.script === 'latin_lower' && (
                <line x1="0" y1="410" x2="1000" y2="410" stroke="#A78BFA" strokeWidth="2" strokeDasharray="6 6" />
              )}
              <line x1="0" y1="850" x2="1000" y2="850" stroke="#FB923C" strokeWidth="2.5" strokeDasharray="8 6" />
              <rect x="95" y="100" width="790" height="780" fill="none" stroke="#E7E5E4" strokeWidth="2" rx="16" />
              <text
                x="500"
                y="540"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="620"
                fill="#1C1917"
                fillOpacity="0.08"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {currentChar}
              </text>
              {currentBox.strokes.map((s, si) => {
                const role = currentBox.roles?.[si];
                const fill = role ? ROLE_STYLE[role]?.color ?? '#1C1917' : '#1C1917';
                return s.contours.map((c, ci) => (
                  <path key={`${si}-${ci}`} d={pointsToSvgPath(c)} fill={fill} />
                ));
              })}
              {activeSvgD && <path d={activeSvgD} fill="#1C1917" opacity="0.92" />}
            </svg>
          </div>

          {currentBox.strokes.length > 0 && currentBox.roles && currentLine.script === 'hangul' && (
            <div className="bg-stone-50 rounded-xl border border-stone-200 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-stone-700">
                  획별 자소 자동 분리 (클릭해 초/중/종성 수정)
                </span>
                <span className="flex items-center gap-2 text-[10px]">
                  <span className="text-blue-700 font-bold">● 초성</span>
                  <span className="text-orange-700 font-bold">● 중성</span>
                  <span className="text-emerald-700 font-bold">● 종성</span>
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
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${st.bg}`}
                    >
                      획 #{si + 1}: {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Extraction Coverage + Style DNA Card + 1-Click Apply */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wand2 className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-bold text-stone-900">필체 DNA 분석 & 11,172자 반영</h3>
            </div>
            <button
              type="button"
              onClick={handleExtractPreview}
              disabled={extracting || writtenTotal === 0}
              className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${extracting ? 'animate-spin' : ''}`} />
              자소 · 필체 DNA 분석
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {error}
            </div>
          )}

          {statusMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMsg}
            </div>
          )}

          {extractResult ? (
            <div className="flex flex-col gap-3">
              {/* Multilingual Script Coverage Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[10px] text-blue-700 font-semibold">한글 67자소</div>
                  <div className="text-lg font-black text-blue-900 font-mono">
                    {extractResult.coverage_summary.covered_total}/67
                  </div>
                  <div className="text-[10px] text-blue-600">
                    문맥벌 +{extractResult.coverage_summary.pro_contextual_extracted}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="text-[10px] text-indigo-700 font-semibold">영문 대·소</div>
                  <div className="text-lg font-black text-indigo-900 font-mono">
                    {extractResult.coverage_summary.latin_lower +
                      extractResult.coverage_summary.latin_upper}
                    /52
                  </div>
                  <div className="text-[10px] text-indigo-600">
                    a-z {extractResult.coverage_summary.latin_lower} · A-Z{' '}
                    {extractResult.coverage_summary.latin_upper}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] text-amber-800 font-semibold">숫자 · 기호</div>
                  <div className="text-lg font-black text-amber-900 font-mono">
                    {extractResult.coverage_summary.digits + extractResult.coverage_summary.punct}/22
                  </div>
                  <div className="text-[10px] text-amber-700">
                    숫자 {extractResult.coverage_summary.digits}/10
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] text-emerald-700 font-semibold">calt 변형 캡처</div>
                  <div className="text-lg font-black text-emerald-900 font-mono">
                    {extractResult.coverage_summary.alternates_captured}
                  </div>
                  <div className="text-[10px] text-emerald-600">반복 자연변화</div>
                </div>
              </div>

              {/* Personal Style DNA Report */}
              {extractResult.style_dna.calibrated && (
                <div className="rounded-xl bg-stone-900 text-amber-50 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5 text-amber-400">
                      <Activity className="w-4 h-4" /> 측정된 내 필체 DNA (Personal Style DNA)
                    </span>
                    <span className="text-[10px] text-stone-400">
                      {extractResult.style_dna.sample_count}자 분석
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div className="bg-stone-800 rounded-lg p-2">
                      <div className="text-stone-400 text-[10px]">글자 종횡비</div>
                      <div className="font-mono font-bold">
                        {extractResult.style_dna.aspect_ratio.toFixed(2)}{' '}
                        <span className="text-[10px] text-amber-300">
                          {extractResult.style_dna.aspect_ratio < 0.94
                            ? '장체형'
                            : extractResult.style_dna.aspect_ratio > 1.06
                            ? '넓적형'
                            : '정방형'}
                        </span>
                      </div>
                    </div>
                    <div className="bg-stone-800 rounded-lg p-2">
                      <div className="text-stone-400 text-[10px]">크기/여백감</div>
                      <div className="font-mono font-bold">
                        {Math.round(extractResult.style_dna.fill_scale * 100)}%
                      </div>
                    </div>
                    <div className="bg-stone-800 rounded-lg p-2">
                      <div className="text-stone-400 text-[10px]">가로획 기울기</div>
                      <div className="font-mono font-bold">
                        {extractResult.style_dna.baseline_slope_deg > 0 ? '+' : ''}
                        {extractResult.style_dna.baseline_slope_deg.toFixed(1)}°
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Thumbnail Grid */}
              <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5 max-h-[190px] overflow-y-auto p-1">
                {[
                  ...Object.values(extractResult.direct_records).map((r) => ({ ...r, kind: 'direct' })),
                  ...Object.values(extractResult.synthesized_records).map((r) => ({ ...r, kind: 'synth' })),
                ]
                  .slice(0, 45)
                  .map((rec) => (
                    <div
                      key={rec.key}
                      title={`${rec.label} (${rec.kind === 'direct' ? '직접 추출' : '파생 합성'})`}
                      className={`p-1 rounded-lg border flex flex-col items-center ${
                        rec.kind === 'direct'
                          ? 'bg-blue-50/40 border-blue-200'
                          : 'bg-amber-50/40 border-amber-200'
                      }`}
                    >
                      <span className="text-[10px] font-bold text-stone-600">{rec.label}</span>
                      <svg viewBox="0 0 1000 1000" className="w-7 h-7">
                        {rec.strokes.map((s, si) =>
                          s.contours.map((c, ci) => (
                            <path key={`${si}-${ci}`} d={pointsToSvgPath(c)} fill="#1C1917" />
                          ))
                        )}
                      </svg>
                    </div>
                  ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 text-xs text-stone-600 leading-relaxed">
              <strong>팁:</strong> 1단계(한글 핵심 20자)만 써도 바로 11,172자 한글을 만들 수 있고,
              2~5단계까지 모두 쓰면 <strong>문맥별 다중벌 한글 + 영문 대·소문자 + 숫자·기호 +
              OpenType calt 반복 변형 + 개인 필체 DNA</strong>까지 완벽하게 반영됩니다.
            </div>
          )}

          <div className="flex flex-col gap-1.5 text-xs text-stone-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={applyStyleDna}
                onChange={(e) => setApplyStyleDna(e.target.checked)}
                className="accent-stone-900"
              />
              <span>측정된 <strong>개인 필체 DNA</strong>(종횡비·크기감·광학 기준선)를 폰트에 자동 적용</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={saveOverrides}
                onChange={(e) => setSaveOverrides(e.target.checked)}
                className="accent-stone-900"
              />
              <span>문장에 직접 쓴 한글 글자도 개별 덮어쓰기(Override)로 보존</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleApplyToProject}
            disabled={applying || writtenTotal === 0}
            className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm shadow-sm disabled:opacity-40 flex items-center justify-center gap-2"
          >
            {applying ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> 필체 DNA & 11,172자 반영 중...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> 이 필체로 한글·영문·숫자 폰트 바로 적용하기
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
