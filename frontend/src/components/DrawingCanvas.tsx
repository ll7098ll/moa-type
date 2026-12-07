import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getStroke } from 'perfect-freehand';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Maximize2,
  Minimize2,
  PenTool,
  Redo2,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { GlyphCategory, GlyphRecord, StrokeData } from '../types';

interface DrawingCanvasProps {
  glyphKey: string;
  label: string;
  hint: string;
  category: GlyphCategory;
  existing?: GlyphRecord;
  zenMode?: boolean;
  onToggleZen?: () => void;
  onSave: (record: GlyphRecord) => Promise<void> | void;
  onDelete?: (glyphKey: string) => Promise<void> | void;
  onPrev?: () => void;
  onNext?: () => void;
}

const PEN_PRESETS = [
  { label: '세필', size: 28 },
  { label: '기본', size: 44 },
  { label: '굵게', size: 62 },
] as const;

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

function buildStrokeOutline(
  points: number[][],
  opts: { size: number; thinning: number; smoothing: number; streamline: number }
): number[][] {
  return getStroke(points, {
    size: opts.size,
    thinning: opts.thinning,
    smoothing: opts.smoothing,
    streamline: opts.streamline,
    simulatePressure: points.every((p) => p[2] === 0.5 || p[2] === 0),
  });
}

export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  glyphKey,
  label,
  hint,
  category,
  existing,
  zenMode = false,
  onToggleZen,
  onSave,
  onDelete,
  onPrev,
  onNext,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const autoPenDetectedRef = useRef(false);

  const [strokes, setStrokes] = useState<StrokeData[]>([]);
  const [svgPaths, setSvgPaths] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<StrokeData[]>([]);
  const [activePoints, setActivePoints] = useState<number[][] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [penSize, setPenSize] = useState(44);
  const [thinning, setThinning] = useState(0.42);
  const [smoothing, setSmoothing] = useState(0.55);
  const [showGhost, setShowGhost] = useState(true);
  const [penOnly, setPenOnly] = useState(false);

  useEffect(() => {
    setStrokes(existing?.strokes ?? []);
    setSvgPaths(existing?.svg_paths ?? []);
    setRedoStack([]);
    setActivePoints(null);
    setDirty(false);
  }, [glyphKey, existing]);

  const toCanvasCoords = (e: React.PointerEvent<SVGSVGElement>): [number, number, number] => {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    const x = Math.max(0, Math.min(1000, ((e.clientX - rect.left) / rect.width) * 1000));
    const y = Math.max(0, Math.min(1000, ((e.clientY - rect.top) / rect.height) * 1000));
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return [Number(x.toFixed(1)), Number(y.toFixed(1)), Number(pressure.toFixed(2))];
  };

  const commitRecord = useCallback(
    async (nextStrokes: StrokeData[], nextSvgPaths: string[]) => {
      setSaving(true);
      try {
        await onSave({
          key: glyphKey,
          label,
          category,
          strokes: nextStrokes,
          svg_paths: nextSvgPaths,
          source: 'canvas',
        });
        setDirty(false);
      } finally {
        setSaving(false);
      }
    },
    [glyphKey, label, category, onSave]
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Smart Palm Rejection: auto-lock pen-only once Apple Pencil / S-Pen is detected
    if (e.pointerType === 'pen' && !autoPenDetectedRef.current) {
      autoPenDetectedRef.current = true;
      setPenOnly(true);
    }
    if (penOnly && e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActivePoints([toCanvasCoords(e)]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activePoints) return;
    if (penOnly && e.pointerType === 'touch') return;
    setActivePoints((prev) => (prev ? [...prev, toCanvasCoords(e)] : [toCanvasCoords(e)]));
  };

  const handlePointerUp = () => {
    if (!activePoints || activePoints.length === 0) return;
    const outline = buildStrokeOutline(activePoints, {
      size: penSize,
      thinning,
      smoothing,
      streamline: 0.5,
    });
    const newStroke: StrokeData = {
      points: activePoints,
      contours:
        outline.length >= 3
          ? [outline.map(([x, y]) => [Number(x.toFixed(1)), Number(y.toFixed(1))])]
          : [],
      size: penSize,
      thinning,
      smoothing,
      streamline: 0.5,
    };
    const nextStrokes = [...strokes, newStroke];
    setStrokes(nextStrokes);
    setRedoStack([]);
    setActivePoints(null);
    setDirty(true);
    void commitRecord(nextStrokes, svgPaths);
  };

  const handleUndo = useCallback(() => {
    if (strokes.length === 0) return;
    const last = strokes[strokes.length - 1];
    const next = strokes.slice(0, -1);
    setStrokes(next);
    setRedoStack((r) => [...r, last]);
    setDirty(true);
    void commitRecord(next, svgPaths);
  }, [strokes, svgPaths, commitRecord]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const restored = redoStack[redoStack.length - 1];
    const next = [...strokes, restored];
    setRedoStack((r) => r.slice(0, -1));
    setStrokes(next);
    setDirty(true);
    void commitRecord(next, svgPaths);
  }, [redoStack, strokes, svgPaths, commitRecord]);

  const handleClear = () => {
    setStrokes([]);
    setSvgPaths([]);
    setRedoStack([]);
    setDirty(true);
    if (onDelete) {
      void onDelete(glyphKey);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void commitRecord(strokes, svgPaths);
      } else if (e.key === 'ArrowLeft' && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight' && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, commitRecord, strokes, svgPaths, onPrev, onNext]);

  const activeSvgD = useMemo(() => {
    if (!activePoints) return '';
    const outline = buildStrokeOutline(activePoints, {
      size: penSize,
      thinning,
      smoothing,
      streamline: 0.5,
    });
    return pointsToSvgPath(outline);
  }, [activePoints, penSize, thinning, smoothing]);

  const renderedStrokes = useMemo(() => {
    return strokes.map((s, idx) => {
      if (s.contours && s.contours.length > 0) {
        return s.contours.map((c, ci) => (
          <path key={`${idx}-${ci}`} d={pointsToSvgPath(c)} fill="#111318" />
        ));
      }
      const outline = buildStrokeOutline(s.points, {
        size: s.size,
        thinning: s.thinning,
        smoothing: s.smoothing,
        streamline: s.streamline,
      });
      return <path key={idx} d={pointsToSvgPath(outline)} fill="#111318" />;
    });
  }, [strokes]);

  const cpHex = label
    ? `U+${(label.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`
    : '';

  return (
    <div className="flex flex-col gap-3.5 bg-surface rounded-2xl border border-hairline p-4 sm:p-5">
      {/* Top Glyph Header — 44px touch-friendly nav buttons for tablet */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-obsidian text-white flex items-center justify-center font-display text-2xl font-bold shrink-0">
            {label}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-ink truncate">{hint}</h2>
              {cpHex && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-paper border border-hairline text-ink-3">
                  {cpHex}
                </span>
              )}
              {existing?.source === 'scan' && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cobalt-soft text-cobalt font-semibold">
                  종이 스캔
                </span>
              )}
              {existing?.source === 'ai_import' && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-semibold">
                  AI 임포트
                </span>
              )}
              {existing?.source === 'demo' && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-ochre-soft text-ochre font-semibold">
                  데모 시드
                </span>
              )}
            </div>
            <p className="text-[11px] text-ink-3 mt-0.5 flex items-center gap-2">
              <span>
                {saving
                  ? '자동 저장 중...'
                  : dirty
                  ? '변경됨'
                  : existing
                  ? '저장 완료'
                  : '아직 작성되지 않음'}
              </span>
              {penOnly && (
                <span className="text-vermilion font-semibold">· 팜 리젝션 ON</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleZen && (
            <button
              type="button"
              onClick={onToggleZen}
              title={zenMode ? '패널 복원' : '집중 필기 모드 (Zen)'}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                zenMode
                  ? 'bg-vermilion-soft border-vermilion/40 text-vermilion'
                  : 'border-hairline text-ink-2 hover:bg-surface-muted'
              }`}
            >
              {zenMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{zenMode ? '기본 보기' : '집중 모드'}</span>
            </button>
          )}
          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              className="min-h-[40px] px-3.5 rounded-xl border border-hairline hover:bg-surface-muted text-ink-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition"
            >
              <ChevronLeft className="w-4 h-4" /> 이전
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="min-h-[40px] px-4 rounded-xl bg-ink hover:bg-obsidian text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition"
            >
              다음 <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive 1000x1000 Vector Drawing Surface — Generous size on Tablet Portrait */}
      <div
        className={`relative w-full mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-hairline shadow-inner paper-grid transition-all ${
          zenMode ? 'max-w-[600px]' : 'max-w-[540px] lg:max-w-[470px]'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 1000 1000"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full touch-draw-surface cursor-crosshair"
        >
          <line x1="500" y1="0" x2="500" y2="1000" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="10 10" />
          <line x1="0" y1="500" x2="1000" y2="500" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="10 10" />
          <line x1="0" y1="150" x2="1000" y2="150" stroke="#2554FF" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="6 6" />
          <line x1="0" y1="850" x2="1000" y2="850" stroke="#FF5C28" strokeOpacity="0.65" strokeWidth="2.5" strokeDasharray="8 6" />
          <text x="18" y="138" fontSize="22" fill="#2554FF" fillOpacity="0.7" fontFamily="monospace">
            TOP
          </text>
          <text x="18" y="838" fontSize="22" fill="#FF5C28" fillOpacity="0.85" fontFamily="monospace">
            BASELINE
          </text>

          <rect
            x="100"
            y="110"
            width="800"
            height="770"
            fill="none"
            stroke="#DCE1EB"
            strokeWidth="2"
            rx="16"
          />

          {showGhost && (
            <text
              x="500"
              y="545"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={category.startsWith('jamo') ? 610 : 640}
              fill="#111318"
              fillOpacity="0.08"
              style={{ pointerEvents: 'none', userSelect: 'none' }}
            >
              {label}
            </text>
          )}

          {svgPaths.map((d, i) => (
            <path key={`svg-${i}`} d={d} fill="#111318" fillRule="evenodd" />
          ))}

          {renderedStrokes}

          {activeSvgD && <path d={activeSvgD} fill="#111318" opacity="0.92" />}
        </svg>
      </div>

      {/* Tablet-Ergonomic Floating Obsidian Canvas Dock */}
      <div className="mx-auto w-full max-w-[560px] flex flex-col gap-2 px-3.5 py-2.5 rounded-2xl bg-obsidian text-white text-xs shadow-md">
        {/* Row 1: 1-Tap Pen Presets + Sliders */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-lg">
            {PEN_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setPenSize(p.size)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  Math.abs(penSize - p.size) <= 4
                    ? 'bg-vermilion text-white'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 flex-1 justify-end min-w-[200px]">
            <label className="flex items-center gap-1.5">
              <span className="text-stone-400 text-[11px]">굵기</span>
              <input
                type="range"
                min={16}
                max={90}
                value={penSize}
                onChange={(e) => setPenSize(Number(e.target.value))}
                className="w-16 sm:w-20 atelier-range"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-stone-400 text-[11px]">필압</span>
              <input
                type="range"
                min={0}
                max={0.85}
                step={0.05}
                value={thinning}
                onChange={(e) => setThinning(Number(e.target.value))}
                className="w-14 sm:w-16 atelier-range"
              />
            </label>
            <label className="hidden sm:flex items-center gap-1.5">
              <span className="text-stone-400 text-[11px]">보정</span>
              <input
                type="range"
                min={0.1}
                max={0.95}
                step={0.05}
                value={smoothing}
                onChange={(e) => setSmoothing(Number(e.target.value))}
                className="w-14 atelier-range"
              />
            </label>
          </div>
        </div>

        {/* Row 2: Touch-sized Action Buttons + Palm Rejection Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-white/10">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPenOnly((p) => !p)}
              title="Apple Pencil / S-Pen 전용 모드 (손바닥 터치 무시)"
              className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                penOnly
                  ? 'bg-vermilion text-white'
                  : 'bg-white/10 text-stone-300 hover:bg-white/20'
              }`}
            >
              {penOnly ? <PenTool className="w-3.5 h-3.5" /> : <Hand className="w-3.5 h-3.5" />}
              <span>{penOnly ? '펜 전용 ON' : '손+펜'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGhost((g) => !g)}
              title="가이드 글자 표시/숨김"
              className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                showGhost ? 'bg-white/20 text-white' : 'bg-white/10 text-stone-400 hover:bg-white/20'
              }`}
            >
              {showGhost ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>가이드</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0}
              title="실행 취소 (Ctrl+Z)"
              className="min-w-[38px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 inline-flex items-center justify-center transition cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="다시 실행 (Ctrl+Shift+Z)"
              className="min-w-[38px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 inline-flex items-center justify-center transition cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokes.length === 0 && svgPaths.length === 0}
              title="전체 지우기"
              className="min-w-[38px] min-h-[36px] px-2.5 rounded-xl bg-white/10 hover:bg-rose-500/85 disabled:opacity-30 inline-flex items-center justify-center gap-1 text-[11px] font-semibold transition cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">지우기</span>
            </button>
            <button
              type="button"
              onClick={() => void commitRecord(strokes, svgPaths)}
              disabled={saving || (strokes.length === 0 && svgPaths.length === 0)}
              title="수동 저장 (Ctrl+S)"
              className="min-h-[36px] px-3 rounded-xl bg-jade hover:bg-jade/90 text-white text-[11px] font-bold disabled:opacity-35 inline-flex items-center gap-1 transition cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> 저장
            </button>
            {category === 'hangul_override' && existing && onDelete && (
              <button
                type="button"
                onClick={() => void onDelete(glyphKey)}
                title="개별 덮어쓰기 삭제"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-rose-500/85 text-stone-300 hover:text-white inline-flex items-center justify-center transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
