import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  AlignCenter,
  AlignLeft,
  ArrowRight,
  BookOpen,
  Frame,
  Hammer,
  Moon,
  PenTool,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Type,
} from 'lucide-react';
import { api } from '../api';
import { DEFAULT_STYLE, useStudio } from '../context/StudioContext';

type SpecimenMode = 'free' | 'waterfall' | 'inuse';

const PANGRAMS = [
  '다람쥐 헌 쳇바퀴에 타고파\n내 손글씨로 만든 한글 폰트 2026!',
  '키스의 고유조건은 입술끼리 만나야 하고\n특별한 기술은 필요치 않다.',
  '가각강 고곰공 과광 궭뙇 맑넓닭삶 힣꿈빵',
  'Hello MOA Type Studio!\n가나다라마바사 0123456789',
];

const WATERFALL_SIZES = [16, 22, 30, 42, 56, 72];

export const PlaygroundPage: React.FC = () => {
  const { activeProject, style, setStyle, revision, overrideKeySet } = useStudio();
  const navigate = useNavigate();

  const [mode, setMode] = useState<SpecimenMode>('free');
  const [previewText, setPreviewText] = useState(PANGRAMS[0]);
  const [fontSize, setFontSize] = useState(42);
  const [align, setAlign] = useState<'left' | 'center'>('left');
  const [darkPaper, setDarkPaper] = useState(false);
  const [pinPreview, setPinPreview] = useState(true);

  const [fontFamilyName, setFontFamilyName] = useState<string>('var(--font-serif)');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeFaceRef = useRef<FontFace | null>(null);

  // Include characters used in "In Use" mockups so every view renders cleanly in the custom font
  const compileText =
    mode === 'inuse'
      ? `${previewText}\n계절이 지나가는 하늘에는 가을로 가득 차 있습니다. 오늘의 손글씨가 한 권의 책과 포스터가 됩니다. 2026년 12월 MOA Type 전시회`
      : previewText;

  useEffect(() => {
    if (!activeProject || !compileText.trim()) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      const t0 = performance.now();
      try {
        const buffer = await api.fetchPreviewWoff2(activeProject.id, compileText, style);
        if (cancelled) return;
        const dynName = `MoaTypePlay_${Date.now()}`;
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
  }, [activeProject, compileText, style, revision]);

  if (!activeProject) return null;
  const base = `/studio/${encodeURIComponent(activeProject.id)}`;

  const clickableChars = Array.from(
    new Set(Array.from(previewText).filter((ch) => ch.trim().length > 0))
  ).slice(0, 48);

  const fontFeatureStyle: React.CSSProperties = {
    fontFamily: fontFamilyName,
    lineHeight: style.line_height,
    fontKerning: style.auto_kerning ? 'normal' : 'none',
    fontFeatureSettings: `"calt" ${style.enable_calt ? 1 : 0}, "kern" ${style.auto_kerning ? 1 : 0}`,
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl font-bold text-ink">라이브 시편실 &amp; 스타일 튜너</h1>
            {loading ? (
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-ochre-soft text-ochre inline-flex items-center gap-1">
                <RefreshCw className="w-3 h-3 animate-spin" /> 컴파일 중
              </span>
            ) : latencyMs !== null ? (
              <span
                className={`text-[11px] font-mono px-2.5 py-0.5 rounded-full font-semibold ${
                  latencyMs <= 300 ? 'bg-jade-soft text-jade' : 'bg-ochre-soft text-ochre'
                }`}
              >
                WOFF2 {latencyMs}ms
              </span>
            ) : null}
          </div>
          <p className="text-xs text-ink-3 mt-0.5">
            자유 문장, 크기 워터폴, 책·포스터 실사용 목업에서 서체 균형을 감상하고 전역 스타일을 실시간으로 조율하세요.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-hairline text-xs font-bold">
            {(
              [
                ['free', '자유 문장', Type],
                ['waterfall', '크기 워터폴', BookOpen],
                ['inuse', '실사용 목업', Frame],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition cursor-pointer ${
                  mode === id ? 'bg-ink text-paper' : 'text-ink-2 hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPinPreview((p) => !p)}
            title="태블릿에서 슬라이더 조절 시 상단 시편 고정"
            className={`lg:hidden min-h-[38px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer ${
              pinPreview
                ? 'bg-vermilion-soft border-vermilion/40 text-vermilion'
                : 'bg-surface border-hairline text-ink-2'
            }`}
          >
            {pinPreview ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
            <span>{pinPreview ? '시편 고정' : '고정 해제'}</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkPaper((d) => !d)}
            title="종이/먹 배경 전환"
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl border border-hairline bg-surface hover:bg-surface-muted text-ink-2 transition cursor-pointer"
          >
            {darkPaper ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Split: Wide Specimen Stage (8 cols) + Parametric Style Tuner (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Interactive Specimen Stage */}
        <section className="lg:col-span-8 flex flex-col gap-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {error}
            </div>
          )}

          {/* MODE 1: Free Interactive Specimen (Sticky on Tablet Portrait while tuning!) */}
          {mode === 'free' && (
            <div
              className={`bg-surface rounded-2xl border border-hairline overflow-hidden flex flex-col ${
                pinPreview ? 'sticky top-[60px] z-20 lg:static shadow-md lg:shadow-none' : ''
              }`}
            >
              {/* Top Toolbar */}
              <div className="px-4 py-3 border-b border-hairline bg-paper/60 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {PANGRAMS.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPreviewText(p)}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-surface border border-hairline hover:border-ink/50 text-ink-2 truncate max-w-[140px] transition cursor-pointer"
                    >
                      예문 #{idx + 1}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <div className="flex items-center border border-hairline rounded-lg overflow-hidden bg-surface">
                    <button
                      type="button"
                      onClick={() => setAlign('left')}
                      className={`p-1.5 cursor-pointer ${
                        align === 'left' ? 'bg-ink text-paper' : 'text-ink-2'
                      }`}
                    >
                      <AlignLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAlign('center')}
                      className={`p-1.5 cursor-pointer ${
                        align === 'center' ? 'bg-ink text-paper' : 'text-ink-2'
                      }`}
                    >
                      <AlignCenter className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-ink-2">
                    <input
                      type="range"
                      min={18}
                      max={88}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="w-24 atelier-range"
                    />
                    <span className="font-mono text-[11px] w-9 text-right tabular-nums">
                      {fontSize}px
                    </span>
                  </label>
                </div>
              </div>

              {/* Editable Specimen Canvas */}
              <div
                className={`p-5 sm:p-6 lg:p-8 min-h-[170px] lg:min-h-[290px] transition-colors ${
                  darkPaper ? 'bg-obsidian text-paper' : 'paper-grid text-ink'
                }`}
              >
                <textarea
                  value={previewText}
                  onChange={(e) => setPreviewText(e.target.value)}
                  rows={3}
                  placeholder="원하는 한글·영문 문장을 자유롭게 입력해 보세요..."
                  style={{
                    ...fontFeatureStyle,
                    fontSize: `${fontSize}px`,
                    textAlign: align,
                  }}
                  className="w-full bg-transparent outline-none resize-y placeholder:opacity-35"
                />
              </div>

              {/* Click-to-Override Strip */}
              <div className="p-4 border-t border-hairline bg-surface">
                <div className="flex items-center justify-between text-[11px] text-ink-3 mb-2">
                  <span className="inline-flex items-center gap-1.5">
                    <PenTool className="w-3.5 h-3.5 text-vermilion" />
                    어색한 글자를 클릭하면 <strong className="text-ink">자소·글자 공방 덮어쓰기</strong>로 즉시 이동합니다
                  </span>
                  <span className="font-mono">{clickableChars.length} chars</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {clickableChars.map((ch) => {
                    const isOverridden = overrideKeySet.has(`char:${ch}`);
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() =>
                          navigate(`${base}/glyphs?char=${encodeURIComponent(ch)}`)
                        }
                        title={`‘${ch}’ 직접 손글씨 덮어쓰기`}
                        className={`w-8 h-8 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          isOverridden
                            ? 'bg-vermilion-soft border-vermilion/50 text-vermilion font-bold'
                            : 'bg-paper border-hairline text-ink hover:bg-ink hover:text-paper'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* MODE 2: Size Waterfall */}
          {mode === 'waterfall' && (
            <div
              className={`rounded-2xl border border-hairline p-6 sm:p-8 flex flex-col gap-6 transition-colors ${
                darkPaper ? 'bg-obsidian text-paper' : 'bg-surface text-ink'
              }`}
            >
              <div className="flex items-center justify-between border-b border-current/10 pb-3">
                <span className="text-xs font-mono opacity-65">
                  TYPE SCALE WATERFALL · {activeProject.family_name_ko} ({activeProject.family_name_en})
                </span>
                <input
                  value={previewText.split('\n')[0]}
                  onChange={(e) => setPreviewText(e.target.value)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-current/5 border border-current/15 outline-none w-56"
                  placeholder="워터폴 테스트 문구"
                />
              </div>

              <div className="flex flex-col divide-y divide-current/10">
                {WATERFALL_SIZES.map((sz) => (
                  <div key={sz} className="py-4 flex items-baseline gap-4 overflow-hidden">
                    <span className="font-mono text-[11px] opacity-50 w-10 shrink-0 tabular-nums">
                      {sz}px
                    </span>
                    <div
                      style={{ ...fontFeatureStyle, fontSize: `${sz}px`, lineHeight: 1.28 }}
                      className="truncate"
                    >
                      {previewText.split('\n')[0] || '다람쥐 헌 쳇바퀴에 타고파'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MODE 3: Editorial "In Use" Mockups (Pangram Pangram / Clova Inspired) */}
          {mode === 'inuse' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Mockup 1: Exhibition Poster */}
              <div className="rounded-2xl bg-obsidian text-paper p-7 flex flex-col justify-between min-h-[340px] border border-obsidian relative overflow-hidden">
                <div className="flex items-center justify-between text-[10px] font-mono text-stone-400">
                  <span>EXHIBITION POSTER · 2026</span>
                  <span className="text-vermilion font-bold">SEOUL ATELIER</span>
                </div>
                <div className="my-6">
                  <div
                    style={{ ...fontFeatureStyle, fontSize: '46px', lineHeight: 1.25 }}
                    className="text-paper break-keep"
                  >
                    {previewText.split('\n')[0] || '오늘의 손글씨가 활자가 됩니다'}
                  </div>
                </div>
                <div className="pt-4 border-t border-white/15 flex items-end justify-between text-[11px] font-mono text-stone-400">
                  <div>
                    <div className="text-paper font-bold">{activeProject.family_name_ko}</div>
                    <div>{activeProject.family_name_en} · v{activeProject.version}</div>
                  </div>
                  <div className="w-7 h-7 rounded-md bg-vermilion text-white flex items-center justify-center font-display text-xs font-bold">
                    한
                  </div>
                </div>
              </div>

              {/* Mockup 2: Literary Book Page */}
              <div className="rounded-2xl bg-[#FFFDF8] text-ink p-7 flex flex-col justify-between min-h-[340px] border border-hairline shadow-xs">
                <div className="flex items-center justify-between text-[10px] font-mono text-ink-3 border-b border-hairline pb-2">
                  <span>CHAPTER 01 · 에세이 본문 예시</span>
                  <span>p. 24</span>
                </div>
                <div
                  style={{ ...fontFeatureStyle, fontSize: '23px', lineHeight: Math.max(1.55, style.line_height) }}
                  className="my-4 text-ink/90"
                >
                  계절이 지나가는 하늘에는 가을로 가득 차 있습니다. 오늘의 손글씨가 한 권의 책과 포스터가 됩니다.
                </div>
                <div className="pt-3 border-t border-hairline text-[11px] text-ink-3 flex items-center justify-between">
                  <span>{activeProject.author || 'MOA Type User'}</span>
                  <span className="font-mono">23px / Leading {style.line_height}</span>
                </div>
              </div>

              {/* Mockup 3: Handwritten Note Card */}
              <div className="md:col-span-2 rounded-2xl paper-grid border border-hairline p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-vermilion font-bold">
                    HANDWRITTEN NOTE CARD
                  </span>
                  <div
                    style={{ ...fontFeatureStyle, fontSize: '30px', lineHeight: 1.45 }}
                    className="mt-2 text-ink"
                  >
                    {previewText}
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-[11px] text-ink-3">
                  <div>2026년 12월</div>
                  <div className="text-ink font-semibold mt-0.5">{activeProject.family_name_ko}</div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Sticky Parametric Style Tuner */}
        <aside className="lg:col-span-4 bg-surface rounded-2xl border border-hairline p-5 flex flex-col gap-4 lg:sticky lg:top-[70px]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-vermilion" />
              <h2 className="text-sm font-bold text-ink">전역 스타일 튜너</h2>
            </div>
            <button
              type="button"
              onClick={() => setStyle(DEFAULT_STYLE)}
              className="text-[11px] text-ink-3 hover:text-ink inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> 초기화
            </button>
          </div>

          {/* Pro OpenType & StyleDNA Switches (4-col on Tablet Portrait, 2-col on Desktop sidebar) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2 text-[11px]">
            {(
              [
                [
                  'use_style_dna',
                  activeProject.style_dna?.calibrated ? '필체 DNA (측정됨)' : '필체 DNA 보정',
                ],
                ['proportional_hangul', '한글 가변폭 자간'],
                ['auto_kerning', '자동 커닝 (kern)'],
                ['enable_calt', '반복 변형 (calt)'],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border cursor-pointer font-semibold transition ${
                  style[field]
                    ? 'bg-vermilion-soft/75 border-vermilion/35 text-ink'
                    : 'bg-paper border-hairline text-ink-3'
                }`}
              >
                <input
                  type="checkbox"
                  checked={style[field]}
                  onChange={(e) => setStyle({ ...style, [field]: e.target.checked })}
                  className="accent-ink"
                />
                <span className="truncate">{label}</span>
              </label>
            ))}
          </div>

          {/* Parametric Sliders (2-col on Tablet Portrait so all 6 sliders fit compactly below pinned preview!) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-x-5 gap-y-3 pt-1 text-xs">
            <SliderRow
              label="획 굵기 보정"
              value={style.stroke_weight}
              min={-14}
              max={24}
              step={1}
              unit="u"
              onChange={(v) => setStyle({ ...style, stroke_weight: v })}
            />
            <SliderRow
              label="기울기 (Slant)"
              value={style.slant_deg}
              min={-15}
              max={15}
              step={0.5}
              unit="°"
              onChange={(v) => setStyle({ ...style, slant_deg: v })}
            />
            <SliderRow
              label="자간 (Tracking)"
              value={style.tracking}
              min={-100}
              max={180}
              step={5}
              unit="u"
              onChange={(v) => setStyle({ ...style, tracking: v })}
            />
            <SliderRow
              label="행간 (Line Height)"
              value={style.line_height}
              min={1.05}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(v) => setStyle({ ...style, line_height: v })}
            />
            <SliderRow
              label="자소 크기 비율"
              value={style.jamo_scale}
              min={0.8}
              max={1.2}
              step={0.02}
              unit="x"
              onChange={(v) => setStyle({ ...style, jamo_scale: v })}
            />
            <SliderRow
              label="손글씨 자연 흔들림"
              value={Math.round(style.jitter * 100)}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) => setStyle({ ...style, jitter: v / 100 })}
            />
          </div>

          <div className="pt-3 border-t border-hairline flex flex-col gap-2">
            <p className="text-[11px] text-ink-3 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-ochre shrink-0" />
              모든 변경 사항은 프로젝트에 자동 저장되어 빌드에 그대로 반영됩니다.
            </p>
            <Link
              to={`${base}/export`}
              className="w-full py-3 px-4 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition shadow-xs"
            >
              <Hammer className="w-4 h-4" /> 이 설정으로 폰트 빌드 &amp; 검증 <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </aside>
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
  <label className="flex flex-col gap-1 text-ink-2">
    <div className="flex items-center justify-between">
      <span className="font-semibold text-[11.5px]">{label}</span>
      <span className="font-mono text-[11px] text-ink font-bold tabular-nums">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full atelier-range"
    />
  </label>
);
