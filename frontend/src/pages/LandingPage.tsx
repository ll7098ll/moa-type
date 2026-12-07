import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Eye,
  FolderKanban,
  Hammer,
  Layers,
  Moon,
  PenTool,
  QrCode,
  ShieldCheck,
  Sparkles,
  Sun,
  Wand2,
} from 'lucide-react';
import { api } from '../api';
import { DEFAULT_STYLE, useStudio } from '../context/StudioContext';

const HERO_SAMPLES = [
  '다람쥐 헌 쳇바퀴에 타고파\n오늘의 손글씨가 내일의 활자가 됩니다.',
  '계절이 지나가는 하늘에는\n가을로 가득 차 있습니다.',
  'Hello MOA Type 2026!\n한글 11,172자 & 영문 통합 제작',
];

export const LandingPage: React.FC = () => {
  const { projects, ensureDefaultProject, setShowNewModal } = useStudio();
  const navigate = useNavigate();

  // Live Interactive Hero Specimen state
  const demoProject = projects[0] ?? null;
  const [heroText, setHeroText] = useState(HERO_SAMPLES[0]);
  const [heroWeight, setHeroWeight] = useState(0);
  const [heroSlant, setHeroSlant] = useState(0);
  const [heroDark, setHeroDark] = useState(false);
  const [heroFontFamily, setHeroFontFamily] = useState<string>('var(--font-serif)');
  const [heroLatency, setHeroLatency] = useState<number | null>(null);
  const [caltDemoOn, setCaltDemoOn] = useState(true);
  const faceRef = useRef<FontFace | null>(null);

  useEffect(() => {
    if (!demoProject || !heroText.trim()) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const t0 = performance.now();
      try {
        const buf = await api.fetchPreviewWoff2(demoProject.id, heroText, {
          ...DEFAULT_STYLE,
          ...(demoProject.style ?? {}),
          stroke_weight: heroWeight,
          slant_deg: heroSlant,
        });
        if (cancelled) return;
        const dyn = `MoaTypeHero_${Date.now()}`;
        const face = new FontFace(dyn, buf);
        await face.load();
        if (cancelled) return;
        document.fonts.add(face);
        if (faceRef.current) document.fonts.delete(faceRef.current);
        faceRef.current = face;
        setHeroFontFamily(`"${dyn}", var(--font-serif)`);
        setHeroLatency(Math.round(performance.now() - t0));
      } catch {
        // gracefully keep fallback serif
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [demoProject, heroText, heroWeight, heroSlant]);

  const enterStudio = async (subpath = 'overview') => {
    const proj = await ensureDefaultProject();
    navigate(`/studio/${encodeURIComponent(proj.id)}/${subpath}`);
  };

  return (
    <div className="flex flex-col">
      {/* 1. Split Editorial Hero */}
      <section className="relative border-b border-hairline overflow-hidden">
        <div className="max-w-[1280px] mx-auto px-5 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Manifesto & CTAs */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-surface border border-hairline text-[11px] font-mono text-ink-2 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-vermilion" />
              <span>MOA TYPE · LOCAL-FIRST KOREAN FOUNDRY · v2.0</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold text-ink leading-[1.16] tracking-tight">
              몇 줄의 획을 모아,
              <br />
              <span className="text-brand">11,172자</span>의 활자를 짓다.
            </h1>

            <p className="text-sm sm:text-base text-ink-2 leading-relaxed max-w-xl">
              외장 GPU나 유료 구독 없이 일반 PC에서 내 필체를 그대로 담은{' '}
              <strong className="text-ink font-semibold">설치 가능한 한글·영문 폰트(.ttf · .otf · .woff2)</strong>를
              만듭니다. 문장 작성, 종이 스캔, 태블릿 펜 필기 중 가장 편한 방법으로 시작하세요.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void enterStudio('sentence')}
                className="px-6 py-3.5 rounded-xl bg-ink hover:bg-obsidian text-paper text-sm font-bold inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
              >
                스튜디오 바로 시작하기 <ArrowRight className="w-4 h-4 text-vermilion" />
              </button>
              <Link
                to="/projects"
                className="px-5 py-3.5 rounded-xl bg-surface hover:bg-surface-muted border border-hairline text-ink text-sm font-semibold inline-flex items-center gap-2 transition"
              >
                <FolderKanban className="w-4 h-4 text-ink-2" /> 서체 서재 보기
              </Link>
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="px-4 py-3.5 rounded-xl text-xs font-semibold text-ink-2 hover:text-ink underline underline-offset-4 transition cursor-pointer"
              >
                + 새 서체 프로젝트 만들기
              </button>
            </div>

            {/* Key Foundry Metrics */}
            <div className="grid grid-cols-3 gap-4 pt-5 border-t border-hairline max-w-lg">
              <div>
                <div className="font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">
                  11,172
                </div>
                <div className="text-[11px] text-ink-3 mt-0.5">현대 한글 전 음절</div>
              </div>
              <div>
                <div className="font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">
                  &lt; 300ms
                </div>
                <div className="text-[11px] text-ink-3 mt-0.5">실시간 WOFF2 시편</div>
              </div>
              <div>
                <div className="font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">
                  100%
                </div>
                <div className="text-[11px] text-ink-3 mt-0.5">로컬 처리 · 무료</div>
              </div>
            </div>
          </div>

          {/* Right: Live Interactive Specimen Playground */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-hairline bg-surface shadow-[0_20px_50px_-24px_rgba(24,22,20,0.22)] overflow-hidden">
              {/* Specimen Window Bar */}
              <div className="px-4 py-3 border-b border-hairline bg-paper/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-vermilion/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-ochre/70" />
                  <span className="w-2.5 h-2.5 rounded-full bg-jade/70" />
                  <span className="text-[11px] font-mono text-ink-2 ml-1.5 truncate">
                    LIVE SPECIMEN · {demoProject ? demoProject.family_name_ko : '내손글씨체'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {heroLatency !== null && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-jade-soft text-jade font-semibold">
                      WOFF2 {heroLatency}ms
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setHeroDark((d) => !d)}
                    className="p-1.5 rounded-lg border border-hairline bg-surface hover:bg-surface-muted text-ink-2 transition"
                    title="종이/먹 배경 전환"
                  >
                    {heroDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Editable Live Surface */}
              <div
                className={`p-6 sm:p-7 transition-colors duration-200 ${
                  heroDark ? 'bg-obsidian text-paper' : 'paper-grid text-ink'
                }`}
              >
                <div className="flex items-center justify-between text-[10.5px] font-mono opacity-60 mb-3">
                  <span>직접 문장을 입력해 실시간 폰트를 체험해 보세요</span>
                  <span>36px / 1.45</span>
                </div>
                <textarea
                  value={heroText}
                  onChange={(e) => setHeroText(e.target.value)}
                  rows={3}
                  style={{
                    fontFamily: heroFontFamily,
                    fontSize: '34px',
                    lineHeight: 1.45,
                  }}
                  className="w-full bg-transparent outline-none resize-none placeholder:opacity-35"
                />
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {HERO_SAMPLES.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setHeroText(s)}
                      className={`text-[10.5px] px-2.5 py-1 rounded-full border transition ${
                        heroDark
                          ? 'border-white/15 bg-white/5 hover:bg-white/10 text-stone-300'
                          : 'border-hairline bg-surface/90 hover:border-ink/40 text-ink-2'
                      }`}
                    >
                      예문 #{idx + 1}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mini Parametric Sliders */}
              <div className="px-5 py-3.5 border-t border-hairline bg-surface flex flex-wrap items-center justify-between gap-4 text-xs">
                <label className="flex items-center gap-2 text-ink-2">
                  <span className="font-semibold">획 굵기</span>
                  <input
                    type="range"
                    min={-10}
                    max={20}
                    value={heroWeight}
                    onChange={(e) => setHeroWeight(Number(e.target.value))}
                    className="w-24 atelier-range"
                  />
                  <span className="font-mono text-[11px] w-7 text-right tabular-nums">
                    {heroWeight > 0 ? `+${heroWeight}` : heroWeight}
                  </span>
                </label>
                <label className="flex items-center gap-2 text-ink-2">
                  <span className="font-semibold">기울기</span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    value={heroSlant}
                    onChange={(e) => setHeroSlant(Number(e.target.value))}
                    className="w-24 atelier-range"
                  />
                  <span className="font-mono text-[11px] w-8 text-right tabular-nums">
                    {heroSlant}°
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => void enterStudio('playground')}
                  className="text-xs font-bold text-vermilion hover:underline inline-flex items-center gap-1 ml-auto cursor-pointer"
                >
                  시편실 전체 열기 <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Choose Your Craft — 3 Input Channels */}
      <section className="max-w-[1280px] mx-auto px-5 py-16 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-vermilion font-bold">
              01 · Input Channels
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink mt-1">
              내 손에 가장 편한 방식으로 시작하세요
            </h2>
          </div>
          <p className="text-xs text-ink-2 max-w-md">
            세 가지 입력 방식은 언제든 하나의 프로젝트 안에서 자유롭게 섞어 쓸 수 있습니다.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              tag: 'RECOMMENDED · 5~10분',
              title: '골든 5줄 문장 쓰기',
              desc: '자연스러운 문장 5줄만 쓰면 초·중·종성 자소와 영문·숫자, 그리고 내 글씨의 비율·기울기(Style DNA)를 한 번에 추출합니다.',
              icon: Wand2,
              route: 'sentence',
              cta: '문장 작성실 열기',
              highlight: true,
            },
            {
              tag: 'ANALOG · 만년필·볼펜',
              title: 'A4 종이 템플릿 스캔',
              desc: 'ArUco 마커가 인쇄된 A4 PDF를 출력해 평소 펜으로 쓰고 스마트폰으로 찍어 올리면 자동 원근 보정 후 벡터화됩니다.',
              icon: Camera,
              route: 'scan',
              cta: '종이 스캔실 열기',
              highlight: false,
            },
            {
              tag: 'PRECISION · Apple Pencil / S-Pen',
              title: '자소·개별 글자 공방',
              desc: '기본 67자소, 문맥별 8벌식 344자소, 그리고 마음에 안 드는 특정 한글 글자만 골라 직접 덮어쓰기로 다듬습니다.',
              icon: PenTool,
              route: 'glyphs',
              cta: '자소 공방 열기',
              highlight: false,
            },
          ].map(({ tag, title, desc, icon: Icon, route, cta, highlight }) => (
            <div
              key={route}
              className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 transition hover:-translate-y-0.5 ${
                highlight
                  ? 'bg-obsidian text-paper border-obsidian shadow-lg'
                  : 'bg-surface text-ink border-hairline hover:border-ink/35'
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-full ${
                      highlight
                        ? 'bg-vermilion text-white'
                        : 'bg-paper border border-hairline text-ink-2'
                    }`}
                  >
                    {tag}
                  </span>
                  <Icon
                    className={`w-5 h-5 ${highlight ? 'text-vermilion' : 'text-ink-2'}`}
                  />
                </div>
                <h3 className="font-display text-xl font-bold">{title}</h3>
                <p
                  className={`text-xs leading-relaxed ${
                    highlight ? 'text-stone-300' : 'text-ink-2'
                  }`}
                >
                  {desc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void enterStudio(route)}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  highlight
                    ? 'bg-paper text-ink hover:bg-white'
                    : 'bg-paper border border-hairline hover:bg-ink hover:text-paper text-ink'
                }`}
              >
                {cta} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 3. 4-Step Editorial Workflow */}
      <section id="workflow" className="border-y border-hairline bg-surface/70">
        <div className="max-w-[1280px] mx-auto px-5 py-16">
          <div className="mb-10">
            <span className="text-[11px] font-mono uppercase tracking-wider text-vermilion font-bold">
              02 · How It Works
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink mt-1">
              복잡한 폰트 공학을 4단계 작업실로 나눴습니다
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-hairline border border-hairline rounded-2xl overflow-hidden">
            {[
              {
                step: 'STEP 01',
                title: '손글씨 입력',
                desc: '5줄 문장, A4 종이 스캔, 또는 태블릿 펜으로 내 필체 샘플을 모읍니다.',
                icon: PenTool,
              },
              {
                step: 'STEP 02',
                title: '8벌식 자소 조합 & DNA',
                desc: '모음 모양과 받침 유무에 따라 초·중·종성 비율을 자동 배치하고 필체 DNA를 학습합니다.',
                icon: Layers,
              },
              {
                step: 'STEP 03',
                title: '라이브 시편 & 튜닝',
                desc: '실제 책·포스터·워터폴 화면에서 굵기·자간·흔들림을 실시간으로 다듬습니다.',
                icon: Eye,
              },
              {
                step: 'STEP 04',
                title: '검증 & 설치 파일 빌드',
                desc: 'Windows·macOS·아래아한글 호환성을 100점 자동 검증 후 TTF·OTF·WOFF2로 추출합니다.',
                icon: Hammer,
              },
            ].map(({ step, title, desc, icon: Icon }) => (
              <div key={step} className="bg-surface p-6 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-vermilion">{step}</span>
                  <Icon className="w-4 h-4 text-ink-3" />
                </div>
                <h3 className="text-base font-bold text-ink">{title}</h3>
                <p className="text-xs text-ink-2 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Bento Feature Showcase */}
      <section id="features" className="max-w-[1280px] mx-auto px-5 py-16 w-full">
        <div className="mb-8">
          <span className="text-[11px] font-mono uppercase tracking-wider text-vermilion font-bold">
            03 · Foundry Technology
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink mt-1">
            기계적인 조합 폰트가 아닌, 진짜 내 필체처럼
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Card 1: Style DNA */}
          <div className="md:col-span-7 bg-surface rounded-2xl border border-hairline p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-ochre bg-ochre-soft px-2.5 py-1 rounded-full font-bold mb-3">
                <Activity className="w-3.5 h-3.5" /> PERSONAL STYLE DNA
              </div>
              <h3 className="text-lg font-bold text-ink">
                글자 종횡비, 여백감, 가로획 기울기까지 자동 측정
              </h3>
              <p className="text-xs text-ink-2 mt-1.5 leading-relaxed">
                사람마다 글씨가 세로로 길쭉하거나(장체형) 살짝 오른쪽 위로 올라가는 고유한 리듬이 있습니다.
                문장 속 필체를 계측해 11,172자 전체에 동일한 필체 DNA를 입힙니다.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 bg-obsidian text-paper rounded-xl p-4 font-mono">
              <div>
                <div className="text-[10px] text-stone-400">종횡비 (Aspect)</div>
                <div className="text-lg font-bold mt-0.5">
                  0.92 <span className="text-[10px] text-vermilion">장체형</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-stone-400">가로획 기울기</div>
                <div className="text-lg font-bold mt-0.5">+2.4°</div>
              </div>
              <div>
                <div className="text-[10px] text-stone-400">여백 밀도</div>
                <div className="text-lg font-bold mt-0.5">84%</div>
              </div>
            </div>
          </div>

          {/* Card 2: OpenType calt Interactive Toggle */}
          <div className="md:col-span-5 bg-surface rounded-2xl border border-hairline p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-jade bg-jade-soft px-2.5 py-1 rounded-full font-bold">
                  <Sparkles className="w-3.5 h-3.5" /> OPENTYPE CALT
                </span>
                <button
                  type="button"
                  onClick={() => setCaltDemoOn((v) => !v)}
                  className={`text-[11px] font-mono px-2.5 py-1 rounded-full border font-bold transition cursor-pointer ${
                    caltDemoOn
                      ? 'bg-ink text-paper border-ink'
                      : 'bg-paper text-ink-2 border-hairline'
                  }`}
                >
                  calt {caltDemoOn ? 'ON' : 'OFF'}
                </button>
              </div>
              <h3 className="text-lg font-bold text-ink">반복 글자 자연 변형</h3>
              <p className="text-xs text-ink-2 mt-1.5 leading-relaxed">
                같은 글자가 연달아 나와도 복사·붙여넣기처럼 보이지 않도록 미세한 위치·형태 변형을 OpenType 테이블에 자동 수록합니다.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-paper border border-hairline flex items-center justify-center gap-1 font-display text-3xl font-bold tracking-wide">
              {['하', '하', '하', ' ', '꿈', '꿈'].map((ch, idx) => (
                <span
                  key={idx}
                  style={
                    caltDemoOn && ch !== ' '
                      ? {
                          transform: `translateY(${idx % 2 === 0 ? -2 : 2}px) rotate(${
                            idx % 3 === 0 ? -2.2 : idx % 3 === 1 ? 1.8 : -0.8
                          }deg) scale(${idx % 2 === 0 ? 1.03 : 0.96})`,
                          display: 'inline-block',
                          transition: 'transform 260ms ease',
                        }
                      : { display: 'inline-block', transition: 'transform 260ms ease' }
                  }
                >
                  {ch === ' ' ? '\u00A0' : ch}
                </span>
              ))}
            </div>
          </div>

          {/* Card 3: Tablet QR Companion */}
          <div className="md:col-span-5 bg-surface rounded-2xl border border-hairline p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-cobalt bg-cobalt-soft px-2.5 py-1 rounded-full font-bold mb-3">
                <QrCode className="w-3.5 h-3.5" /> WI-FI COMPANION
              </div>
              <h3 className="text-lg font-bold text-ink">아이패드·갤럭시탭 QR 즉시 필기</h3>
              <p className="text-xs text-ink-2 mt-1.5 leading-relaxed">
                별도 앱 설치 없이 같은 Wi-Fi에서 QR 코드만 찍으면 현재 작업 중인 필기실이 태블릿 브라우저에 열리고, Apple Pencil · S-Pen 필압 그대로 PC에 저장됩니다.
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-ink-3 font-mono pt-2 border-t border-hairline">
              <CheckCircle2 className="w-3.5 h-3.5 text-jade" />
              <span>PointerEvents 필압 · 팜 리젝션(touch-action: none) 내장</span>
            </div>
          </div>

          {/* Card 4: Local Privacy + Validator + AI Bridge */}
          <div className="md:col-span-7 bg-surface rounded-2xl border border-hairline p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-vermilion bg-vermilion-soft px-2.5 py-1 rounded-full font-bold mb-3">
                <ShieldCheck className="w-3.5 h-3.5" /> LOCAL ENGINE &amp; COLAB AI BRIDGE
              </div>
              <h3 className="text-lg font-bold text-ink">
                내 필체는 내 PC에만 보관 · 필요할 때만 Colab AI 확장
              </h3>
              <p className="text-xs text-ink-2 mt-1.5 leading-relaxed">
                `skia-pathops` 윤곽선 자동 합집합으로 겹친 획 구멍을 제거하고, Windows · macOS · 아래아한글(HWP) 호환성을 자동 검증합니다. 붓글씨·흘림체 스타일 전이가 필요할 땐 무료 Google Colab T4 브릿지도 원클릭으로 연동됩니다.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {['skia-pathops Union', 'OS/2 Wansung 검증', 'A4 시편 PDF 자동 생성', '.hfont.zip 자동 백업', 'Colab T4 브릿지'].map(
                (chip) => (
                  <span
                    key={chip}
                    className="px-2.5 py-1 rounded-lg bg-paper border border-hairline text-ink-2 font-medium inline-flex items-center gap-1"
                  >
                    <Cpu className="w-3 h-3 text-ink-3" /> {chip}
                  </span>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Bottom Conversion Banner */}
      <section className="max-w-[1280px] mx-auto px-5 pt-4 pb-8 w-full">
        <div className="rounded-3xl bg-obsidian text-paper p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
          <div className="max-w-xl relative z-10">
            <span className="text-[11px] font-mono uppercase tracking-wider text-vermilion font-bold">
              Ready to Craft
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1.5 leading-snug">
              당신의 손글씨, 오늘 설치 가능한 폰트로 남겨보세요.
            </h2>
            <p className="text-xs sm:text-sm text-stone-300 mt-2">
              회원가입도, 클라우드 업로드도 필요 없습니다. 지금 바로 스튜디오를 열어 첫 문장을 써 보세요.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 relative z-10 shrink-0">
            <button
              type="button"
              onClick={() => void enterStudio('sentence')}
              className="px-6 py-3.5 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer"
            >
              스튜디오 시작하기 <ArrowRight className="w-4 h-4" />
            </button>
            <Link
              to="/projects"
              className="px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-paper text-sm font-semibold transition"
            >
              서체 서재 열기
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
