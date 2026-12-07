import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getStroke } from 'perfect-freehand';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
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
  onSave: (record: GlyphRecord) => Promise<void> | void;
  onDelete?: (glyphKey: string) => Promise<void> | void;
  onPrev?: () => void;
  onNext?: () => void;
}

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
  onSave,
  onDelete,
  onPrev,
  onNext,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [strokes, setStrokes] = useState<StrokeData[]>([]);
  const [svgPaths, setSvgPaths] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<StrokeData[]>([]);
  const [activePoints, setActivePoints] = useState<number[][] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Pen parameters
  const [penSize, setPenSize] = useState(44);
  const [thinning, setThinning] = useState(0.42);
  const [smoothing, setSmoothing] = useState(0.55);
  const [showGhost, setShowGhost] = useState(true);

  // Load glyph when key changes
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
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasCoords(e);
    setActivePoints([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activePoints) return;
    const pt = toCanvasCoords(e);
    setActivePoints((prev) => (prev ? [...prev, pt] : [pt]));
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
      contours: outline.length >= 3 ? [outline.map(([x, y]) => [Number(x.toFixed(1)), Number(y.toFixed(1))])] : [],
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

  // Keyboard shortcuts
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
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, commitRecord, strokes, svgPaths]);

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
          <path key={`${idx}-${ci}`} d={pointsToSvgPath(c)} fill="#1C1917" />
        ));
      }
      const outline = buildStrokeOutline(s.points, {
        size: s.size,
        thinning: s.thinning,
        smoothing: s.smoothing,
        streamline: s.streamline,
      });
      return <path key={idx} d={pointsToSvgPath(outline)} fill="#1C1917" />;
    });
  }, [strokes]);

  return (
    <div className="flex flex-col gap-3 bg-white rounded-2xl border border-stone-200 shadow-sm p-4">
      {/* Top glyph header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-stone-900 text-amber-50 flex items-center justify-center text-2xl font-semibold shadow-inner">
            {label}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-stone-900">{hint}</h2>
              {existing?.source === 'scan' && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-medium">
                  종이 스캔
                </span>
              )}
              {existing?.source === 'ai_import' && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-medium">
                  AI 임포트
                </span>
              )}
              {existing?.source === 'demo' && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                  데모 시드
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500">
              {saving ? '자동 저장 중...' : dirty ? '변경됨' : existing ? '저장 완료 (자동 동기화)' : '아직 작성되지 않음'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              className="px-2.5 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-medium flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> 이전
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium flex items-center gap-1"
            >
              다음 <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Pen controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-stone-50 rounded-xl border border-stone-200/80 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-stone-700 font-medium">
            <span>펜 굵기</span>
            <input
              type="range"
              min={16}
              max={90}
              value={penSize}
              onChange={(e) => setPenSize(Number(e.target.value))}
              className="w-20 accent-stone-900"
            />
            <span className="w-6 text-right tabular-nums text-stone-500">{penSize}</span>
          </label>
          <label className="flex items-center gap-2 text-stone-700 font-medium">
            <span>필압 변화</span>
            <input
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={thinning}
              onChange={(e) => setThinning(Number(e.target.value))}
              className="w-20 accent-stone-900"
            />
          </label>
          <label className="flex items-center gap-2 text-stone-700 font-medium">
            <span>보정</span>
            <input
              type="range"
              min={0.1}
              max={0.95}
              step={0.05}
              value={smoothing}
              onChange={(e) => setSmoothing(Number(e.target.value))}
              className="w-16 accent-stone-900"
            />
          </label>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowGhost((g) => !g)}
            title="가이드 글자 표시/숨김"
            className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 ${
              showGhost
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'border-stone-200 text-stone-500 hover:bg-stone-100'
            }`}
          >
            {showGhost ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            가이드
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            title="실행 취소 (Ctrl+Z)"
            className="p-1.5 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="다시 실행 (Ctrl+Shift+Z)"
            className="p-1.5 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-40"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={strokes.length === 0 && svgPaths.length === 0}
            title="전체 지우기"
            className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-40 flex items-center gap-1"
          >
            <Eraser className="w-3.5 h-3.5" /> 지우기
          </button>
          <button
            type="button"
            onClick={() => void commitRecord(strokes, svgPaths)}
            disabled={saving || (strokes.length === 0 && svgPaths.length === 0)}
            title="수동 저장 (Ctrl+S)"
            className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium disabled:opacity-40 flex items-center gap-1"
          >
            <Save className="w-3.5 h-3.5" /> 저장
          </button>
          {category === 'hangul_override' && existing && onDelete && (
            <button
              type="button"
              onClick={() => void onDelete(glyphKey)}
              title="개별 덮어쓰기 삭제 (자소 조합으로 복원)"
              className="p-1.5 rounded-lg border border-stone-200 text-stone-500 hover:text-rose-600 hover:border-rose-200"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive 1000x1000 Vector Drawing Surface */}
      <div className="relative w-full max-w-[460px] mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-stone-300 shadow-inner paper-grid">
        <svg
          ref={svgRef}
          viewBox="0 0 1000 1000"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full touch-draw-surface cursor-crosshair"
        >
          {/* Typography guide lines */}
          <line x1="500" y1="0" x2="500" y2="1000" stroke="#D6D3D1" strokeWidth="2" strokeDasharray="10 10" />
          <line x1="0" y1="500" x2="1000" y2="500" stroke="#D6D3D1" strokeWidth="2" strokeDasharray="10 10" />
          {/* Cap Height / Hangul Top */}
          <line x1="0" y1="150" x2="1000" y2="150" stroke="#93C5FD" strokeWidth="2" strokeDasharray="6 6" />
          {/* Baseline (font y = 0) */}
          <line x1="0" y1="850" x2="1000" y2="850" stroke="#FB923C" strokeWidth="2.5" strokeDasharray="8 6" />
          <text x="16" y="140" fontSize="24" fill="#60A5FA" fontFamily="sans-serif">
            TOP
          </text>
          <text x="16" y="838" fontSize="24" fill="#EA580C" fontFamily="sans-serif">
            BASELINE
          </text>

          {/* Safe writing margin frame */}
          <rect
            x="100"
            y="110"
            width="800"
            height="770"
            fill="none"
            stroke="#E7E5E4"
            strokeWidth="2"
            rx="16"
          />

          {/* Onion-skin ghost guide character */}
          {showGhost && (
            <text
              x="500"
              y="545"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={category.startsWith('jamo') ? 610 : 640}
              fill="#1C1917"
              fillOpacity="0.09"
              style={{ pointerEvents: 'none', userSelect: 'none' }}
            >
              {label}
            </text>
          )}

          {/* Imported SVG paths (from paper scan / AI import) */}
          {svgPaths.map((d, i) => (
            <path key={`svg-${i}`} d={d} fill="#1C1917" fillRule="evenodd" />
          ))}

          {/* Saved strokes */}
          {renderedStrokes}

          {/* Active live stroke */}
          {activeSvgD && <path d={activeSvgD} fill="#1C1917" opacity="0.92" />}
        </svg>
      </div>

      <p className="text-[11px] text-center text-stone-400">
        마우스, 타블렛 펜, 또는 상단 <strong>태블릿 QR</strong>로 아이패드·갤럭시탭에서 Apple Pencil / S-Pen으로 필기할 수 있습니다.
      </p>
    </div>
  );
};
