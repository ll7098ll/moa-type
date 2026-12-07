import React, { useMemo, useRef, useState } from 'react';
import { getStroke } from 'perfect-freehand';
import {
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
  const defaultSentence =
    presets[0]?.text ?? '다람쥐 헌 쳇바퀴에 타고파 푸른 별빛 유자향 요정';

  const [sentence, setSentence] = useState(defaultSentence);
  const [boxMap, setBoxMap] = useState<Record<number, BoxState>>({});
  const [activeIdx, setActiveIdx] = useState(0);
  const [activePoints, setActivePoints] = useState<number[][] | null>(null);
  const [penSize, setPenSize] = useState(40);
  const [thinning, setThinning] = useState(0.42);
  const [saveOverrides, setSaveOverrides] = useState(true);

  const [extracting, setExtracting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [extractResult, setExtractResult] = useState<SentenceExtractResponse | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const chars = useMemo(
    () => Array.from(sentence).filter((ch) => ch.trim().length > 0),
    [sentence]
  );

  const safeIdx = Math.min(activeIdx, Math.max(0, chars.length - 1));
  const currentChar = chars[safeIdx] ?? '';
  const currentBox = boxMap[safeIdx] ?? { strokes: [] };

  const writtenCount = useMemo(
    () => chars.filter((_, idx) => (boxMap[idx]?.strokes.length ?? 0) > 0).length,
    [chars, boxMap]
  );

  const handleSentenceChange = (nextText: string) => {
    setSentence(nextText);
    setBoxMap({});
    setActiveIdx(0);
    setExtractResult(null);
    setStatusMsg(null);
  };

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
      const prevBox = prev[safeIdx] ?? { strokes: [] };
      return {
        ...prev,
        [safeIdx]: { strokes: [...prevBox.strokes, stroke], roles: undefined },
      };
    });
    setActivePoints(null);
  };

  const handleUndo = () => {
    setBoxMap((prev) => {
      const prevBox = prev[safeIdx];
      if (!prevBox || prevBox.strokes.length === 0) return prev;
      return {
        ...prev,
        [safeIdx]: { strokes: prevBox.strokes.slice(0, -1), roles: undefined },
      };
    });
  };

  const handleClearBox = () => {
    setBoxMap((prev) => ({ ...prev, [safeIdx]: { strokes: [], roles: undefined } }));
  };

  const buildPayload = () =>
    chars.map((ch, idx) => ({
      char: ch,
      strokes: boxMap[idx]?.strokes ?? [],
      roles: boxMap[idx]?.roles,
    }));

  const handleExtractPreview = async () => {
    if (writtenCount === 0) {
      setError('먼저 위 문장의 글자를 하나 이상 써 주세요.');
      return;
    }
    setExtracting(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.extractSentence(projectId, buildPayload());
      setExtractResult(res);
      // Sync auto-detected stroke roles into boxMap so user can inspect & tweak them!
      setBoxMap((prev) => {
        const next = { ...prev };
        res.syllables.forEach((syl, idx) => {
          if (next[idx]?.strokes.length) {
            next[idx] = { ...next[idx], roles: syl.roles };
          }
        });
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '자소 자동 추출 실패');
    } finally {
      setExtracting(false);
    }
  };

  const handleToggleStrokeRole = (strokeIndex: number) => {
    const ch = currentChar;
    const cycle = hasBatchim(ch) ? ['L', 'V', 'T'] : ['L', 'V'];
    setBoxMap((prev) => {
      const box = prev[safeIdx];
      if (!box) return prev;
      const roles =
        box.roles && box.roles.length === box.strokes.length
          ? [...box.roles]
          : box.strokes.map(() => 'L');
      const cur = roles[strokeIndex] ?? 'L';
      roles[strokeIndex] = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
      return { ...prev, [safeIdx]: { ...box, roles } };
    });
  };

  const handleApplyToProject = async () => {
    if (writtenCount === 0) {
      setError('먼저 문장을 작성해 주세요.');
      return;
    }
    setApplying(true);
    setError(null);
    try {
      const res = await api.applySentence(projectId, buildPayload(), saveOverrides);
      const cov = res.coverage_summary;
      const summary = `직접 추출 ${cov.direct_extracted}자소 + 자동 파생 합성 ${cov.auto_synthesized}자소 = 총 ${cov.covered_total}/67자소 반영 완료!`;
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
      {/* Hero Banner & Sentence Selector */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full mb-1">
              <Sparkles className="w-3.5 h-3.5" /> 추천 초간편 모드 · 1분 만에 내 손글씨 11,172자 완성
            </div>
            <h2 className="text-base font-bold text-stone-900">
              문장 한 줄만 쓰면 초성·중성·종성을 자동 추출해 전체 폰트를 만듭니다
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              67개 자소를 따로 그릴 필요 없이 자연스럽게 문장을 쓰면, 필순과 8벌식 위치로 자소를
              자동 분리하고 쌍자음·복합모음·겹받침까지 파생 합성합니다.
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs font-bold text-stone-800">
              작성 진행률{' '}
              <span className="font-mono text-amber-700">
                {writtenCount} / {chars.length}자
              </span>
            </div>
            <div className="w-40 h-2 rounded-full bg-stone-200 overflow-hidden mt-1">
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${chars.length ? (writtenCount / chars.length) * 100 : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Preset chips + custom input */}
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSentenceChange(p.text)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                sentence === p.text
                  ? 'bg-stone-900 border-stone-900 text-white'
                  : 'bg-stone-50 border-stone-200 text-stone-700 hover:border-stone-400'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-stone-600 shrink-0">직접 문장 입력:</span>
          <input
            value={sentence}
            onChange={(e) => handleSentenceChange(e.target.value)}
            placeholder="원하는 한국어 문장을 입력하세요..."
            className="flex-1 px-3 py-2 rounded-xl border border-stone-300 focus:border-stone-900 outline-none font-medium"
          />
        </div>

        {/* Manuscript Box Strip */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {chars.map((ch, idx) => {
            const box = boxMap[idx];
            const drawn = (box?.strokes.length ?? 0) > 0;
            const isSelected = idx === safeIdx;
            return (
              <button
                key={`${idx}-${ch}`}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`relative w-14 h-16 rounded-xl border transition flex flex-col items-center justify-between p-1 ${
                  isSelected
                    ? 'border-stone-900 bg-amber-50 ring-2 ring-amber-400'
                    : drawn
                    ? 'border-emerald-300 bg-emerald-50/40 hover:border-stone-500'
                    : 'border-stone-200 bg-white hover:border-stone-400'
                }`}
              >
                <span className="text-[10px] font-bold text-stone-500 leading-none">{ch}</span>
                {drawn ? (
                  <svg viewBox="0 0 1000 1000" className="w-10 h-10">
                    {box!.strokes.map((s, si) => {
                      const role = box!.roles?.[si];
                      const fill = role ? ROLE_STYLE[role]?.color ?? '#1C1917' : '#1C1917';
                      return s.contours.map((c, ci) => (
                        <path key={`${si}-${ci}`} d={pointsToSvgPath(c)} fill={fill} />
                      ));
                    })}
                  </svg>
                ) : (
                  <span className="text-lg text-stone-300 font-light">{ch}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Writing Pad + Extraction Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Active Syllable Canvas */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200 shadow-sm p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-xl bg-stone-900 text-amber-50 flex items-center justify-center text-2xl font-bold">
                {currentChar}
              </div>
              <div>
                <div className="text-sm font-bold text-stone-900">
                  {safeIdx + 1} / {chars.length}번째 글자 — ‘{currentChar}’
                </div>
                <div className="text-[11px] text-stone-500">
                  평소 손글씨대로 초성 → 중성 → 종성 순서로 자연스럽게 써 주세요.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safeIdx <= 0}
                onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                className="px-2.5 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-xs disabled:opacity-40 flex items-center gap-0.5"
              >
                <ChevronLeft className="w-4 h-4" /> 이전
              </button>
              <button
                type="button"
                disabled={safeIdx >= chars.length - 1}
                onClick={() => setActiveIdx((i) => Math.min(chars.length - 1, i + 1))}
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

          {/* Drawing Surface */}
          <div className="relative w-full max-w-[400px] mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-stone-300 shadow-inner paper-grid">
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
              <rect x="95" y="100" width="790" height="780" fill="none" stroke="#E7E5E4" strokeWidth="2" rx="16" />
              <text
                x="500"
                y="540"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="640"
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

          {/* Per-stroke clickable L/V/T role correction chips */}
          {currentBox.strokes.length > 0 && currentBox.roles && (
            <div className="bg-stone-50 rounded-xl border border-stone-200 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-stone-700">
                  획별 자소 자동 분리 결과 (클릭하여 초/중/종성 변경 가능)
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

        {/* Right: Extraction Preview & 1-Click Apply */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wand2 className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-bold text-stone-900">자소 자동 추출 & 11,172자 반영</h3>
            </div>
            <button
              type="button"
              onClick={handleExtractPreview}
              disabled={extracting || writtenCount === 0}
              className="px-3.5 py-2 rounded-xl border border-stone-900 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${extracting ? 'animate-spin' : ''}`} />
              자소 자동 분리 분석
            </button>
          </div>

          <p className="text-xs text-stone-600 leading-relaxed">
            문장을 다 쓴 뒤 <strong>[자소 자동 분리 분석]</strong>을 누르면 각 글자의 획을{' '}
            <span className="text-blue-700 font-bold">초성</span>·
            <span className="text-orange-700 font-bold">중성</span>·
            <span className="text-emerald-700 font-bold">종성</span>으로 자동 추출하고, 추출된 기본
            자음·모음으로 쌍자음(<code>ㄲ ㄸ ㅃ ㅆ ㅉ</code>)·복합모음(<code>ㅐ ㅔ ㅘ ㅝ ㅢ</code>
            )·겹받침(<code>ㄺ ㄻ ㅄ</code>)까지 자동 합성합니다.
          </p>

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

          {extractResult && (
            <div className="flex flex-col gap-3">
              {/* Coverage Stat Cards */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] text-blue-700 font-semibold">문장 직접 추출</div>
                  <div className="text-xl font-black text-blue-900 font-mono">
                    {extractResult.coverage_summary.direct_extracted}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] text-amber-800 font-semibold">자동 파생 합성</div>
                  <div className="text-xl font-black text-amber-900 font-mono">
                    +{extractResult.coverage_summary.auto_synthesized}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] text-emerald-800 font-semibold">67자소 완성도</div>
                  <div className="text-xl font-black text-emerald-900 font-mono">
                    {extractResult.coverage_summary.covered_total}/67
                  </div>
                </div>
              </div>

              {/* Extracted Jamo Visual Thumbnails */}
              <div>
                <div className="text-[11px] font-bold text-stone-700 mb-1.5">
                  추출 및 자동 합성된 자소 미리보기 (최대 36개 표시)
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5 max-h-[230px] overflow-y-auto p-1">
                  {[
                    ...Object.values(extractResult.direct_records).map((r) => ({ ...r, kind: 'direct' })),
                    ...Object.values(extractResult.synthesized_records).map((r) => ({ ...r, kind: 'synth' })),
                  ]
                    .filter((r) => r.key.startsWith('jamo:'))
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
                        <svg viewBox="0 0 1000 1000" className="w-8 h-8">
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
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-stone-700 pt-1">
            <input
              type="checkbox"
              checked={saveOverrides}
              onChange={(e) => setSaveOverrides(e.target.checked)}
              className="accent-stone-900"
            />
            <span>문장에 직접 쓴 {writtenCount}개 글자 자체도 개별 덮어쓰기(Override)로 함께 보존</span>
          </label>

          <button
            type="button"
            onClick={handleApplyToProject}
            disabled={applying || writtenCount === 0}
            className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm shadow-sm disabled:opacity-40 flex items-center justify-center gap-2"
          >
            {applying ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> 자소 추출 및 프로젝트 반영 중...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> 이 문장 필체로 11,172자 폰트에 바로 적용하기
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
