import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCcw, Sliders, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { StyleDNA, StyleSettings } from '../types';

interface LivePreviewPanelProps {
  projectId: string;
  style: StyleSettings;
  styleDna?: StyleDNA;
  revision: number;
  overrideKeys: Set<string>;
  onStyleChange: (next: StyleSettings) => void;
  onSelectCharOverride: (ch: string) => void;
}

const DEFAULT_STYLE: StyleSettings = {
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

const PANGRAMS = [
  '다람쥐 헌 쳇바퀴에 타고파',
  '키스의 고유조건은 입술끼리 만나야 하고',
  '가각강 고곰공 과광 궭뙇 맑넓닭삶 힣꿈빵',
  'Hello HandFont 2026! 내 손글씨 폰트',
];

export const LivePreviewPanel: React.FC<LivePreviewPanelProps> = ({
  projectId,
  style,
  styleDna,
  revision,
  overrideKeys,
  onStyleChange,
  onSelectCharOverride,
}) => {
  const [previewText, setPreviewText] = useState(
    '다람쥐 헌 쳇바퀴에 타고파\n내 손글씨로 만든 한글 폰트 2026!'
  );
  const [fontSize, setFontSize] = useState(34);
  const [fontFamilyName, setFontFamilyName] = useState<string>('sans-serif');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeFaceRef = useRef<FontFace | null>(null);

  useEffect(() => {
    if (!projectId || !previewText.trim()) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      const t0 = performance.now();
      try {
        const buffer = await api.fetchPreviewWoff2(projectId, previewText, style);
        if (cancelled) return;
        const dynName = `HandFontLive_${Date.now()}`;
        const face = new FontFace(dynName, buffer);
        await face.load();
        if (cancelled) return;
        document.fonts.add(face);
        if (activeFaceRef.current) {
          document.fonts.delete(activeFaceRef.current);
        }
        activeFaceRef.current = face;
        setFontFamilyName(`"${dynName}", sans-serif`);
        setLatencyMs(Math.round(performance.now() - t0));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '미리보기 생성 실패');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [projectId, previewText, style, revision]);

  // Unique clickable characters from previewText for instant Direct Override
  const clickableChars = Array.from(
    new Set(Array.from(previewText).filter((ch) => ch.trim().length > 0))
  ).slice(0, 42);

  return (
    <div className="flex flex-col gap-4">
      {/* Live Typography Preview Card */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-bold text-stone-900">실시간 문장 미리보기</h3>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            {loading ? (
              <span className="flex items-center gap-1 text-amber-700">
                <RefreshCw className="w-3 h-3 animate-spin" /> 컴파일 중
              </span>
            ) : latencyMs !== null ? (
              <span
                className={`px-2 py-0.5 rounded-full font-mono ${
                  latencyMs <= 300
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                WOFF2 {latencyMs}ms
              </span>
            ) : null}
          </div>
        </div>

        {/* Preset Pangrams */}
        <div className="flex flex-wrap gap-1.5">
          {PANGRAMS.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setPreviewText(p)}
              className="text-[11px] px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 truncate max-w-[165px]"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Rendered Preview Surface */}
        <div className="rounded-xl border border-stone-200 bg-[#FFFEFB] p-4 min-h-[145px]">
          <textarea
            value={previewText}
            onChange={(e) => setPreviewText(e.target.value)}
            rows={3}
            placeholder="테스트 문장을 자유롭게 입력해 보세요..."
            style={{
              fontFamily: fontFamilyName,
              fontSize: `${fontSize}px`,
              lineHeight: style.line_height,
              fontKerning: style.auto_kerning ? 'normal' : 'none',
              fontFeatureSettings: `"calt" ${style.enable_calt ? 1 : 0}, "kern" ${style.auto_kerning ? 1 : 0}`,
            }}
            className="w-full bg-transparent outline-none resize-y text-stone-900 placeholder:text-stone-300"
          />
        </div>

        {error && <p className="text-xs text-rose-600">{error}</p>}

        {/* Size slider */}
        <div className="flex items-center justify-between gap-3 text-xs text-stone-600">
          <span>미리보기 크기</span>
          <input
            type="range"
            min={18}
            max={68}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="flex-1 accent-stone-900"
          />
          <span className="w-10 text-right font-mono">{fontSize}px</span>
        </div>

        {/* Click-to-override character chips */}
        <div className="border-t border-stone-100 pt-2.5">
          <p className="text-[11px] text-stone-500 mb-1.5">
            어색한 글자를 클릭하면 <strong>직접 손글씨 덮어쓰기(Override)</strong>로 즉시 편집합니다:
          </p>
          <div className="flex flex-wrap gap-1">
            {clickableChars.map((ch) => {
              const isOverridden = overrideKeys.has(`char:${ch}`);
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => onSelectCharOverride(ch)}
                  title={`'${ch}' 직접 손글씨 편집`}
                  className={`w-7 h-7 rounded-md text-xs font-medium border transition ${
                    isOverridden
                      ? 'bg-amber-100 border-amber-400 text-amber-900 font-bold'
                      : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-900 hover:text-white'
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Style Tuner Card */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-stone-700" />
            <h3 className="text-sm font-bold text-stone-900">전역 스타일 튜너</h3>
          </div>
          <button
            type="button"
            onClick={() => onStyleChange(DEFAULT_STYLE)}
            className="text-[11px] text-stone-500 hover:text-stone-900 flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> 초기화
          </button>
        </div>

        {/* Pro OpenType & StyleDNA Switches */}
        <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
          {(
            [
              ['use_style_dna', styleDna?.calibrated ? '필체 DNA 보정 (측정됨)' : '필체 DNA 보정'],
              ['proportional_hangul', '한글 가변폭 자간'],
              ['auto_kerning', '윤곽선 자동 커닝 (kern)'],
              ['enable_calt', 'OpenType 반복변형 (calt)'],
            ] as const
          ).map(([field, label]) => (
            <label
              key={field}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer font-medium transition ${
                style[field]
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-stone-50 border-stone-200 text-stone-500'
              }`}
            >
              <input
                type="checkbox"
                checked={style[field]}
                onChange={(e) => onStyleChange({ ...style, [field]: e.target.checked })}
                className="accent-stone-900"
              />
              <span className="truncate">{label}</span>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 text-xs">
          <SliderRow
            label="획 굵기 보정"
            value={style.stroke_weight}
            min={-14}
            max={24}
            step={1}
            unit="u"
            onChange={(v) => onStyleChange({ ...style, stroke_weight: v })}
          />
          <SliderRow
            label="기울기 (Slant)"
            value={style.slant_deg}
            min={-15}
            max={15}
            step={0.5}
            unit="°"
            onChange={(v) => onStyleChange({ ...style, slant_deg: v })}
          />
          <SliderRow
            label="자간 (Tracking)"
            value={style.tracking}
            min={-100}
            max={180}
            step={5}
            unit="u"
            onChange={(v) => onStyleChange({ ...style, tracking: v })}
          />
          <SliderRow
            label="행간 (Line Height)"
            value={style.line_height}
            min={1.05}
            max={2.0}
            step={0.05}
            unit="x"
            onChange={(v) => onStyleChange({ ...style, line_height: v })}
          />
          <SliderRow
            label="자소 크기 비율"
            value={style.jamo_scale}
            min={0.8}
            max={1.2}
            step={0.02}
            unit="x"
            onChange={(v) => onStyleChange({ ...style, jamo_scale: v })}
          />
          <SliderRow
            label="손글씨 자연 흔들림"
            value={Math.round(style.jitter * 100)}
            min={0}
            max={100}
            step={5}
            unit="%"
            onChange={(v) => onStyleChange({ ...style, jitter: v / 100 })}
          />
        </div>
      </div>
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({ label, value, min, max, step, unit, onChange }) => (
  <label className="flex items-center justify-between gap-2 text-stone-700">
    <span className="w-28 shrink-0 font-medium">{label}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="flex-1 accent-stone-900"
    />
    <span className="w-12 text-right font-mono text-stone-500">
      {value}
      {unit}
    </span>
  </label>
);
