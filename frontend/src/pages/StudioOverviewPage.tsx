import React from 'react';
import { Link } from 'react-router';
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  Hammer,
  PenTool,
  QrCode,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const StudioOverviewPage: React.FC = () => {
  const {
    activeProject,
    catalog,
    glyphs,
    quickDoneCount,
    overrideKeySet,
    seedMissingDemo,
    setShowQr,
  } = useStudio();

  if (!activeProject) return null;

  const base = `/studio/${encodeURIComponent(activeProject.id)}`;
  const totalGlyphs = Object.keys(glyphs).length;
  const asciiDone = catalog ? catalog.ascii.filter((it) => Boolean(glyphs[it.key])).length : 0;
  const proDone = catalog ? catalog.pro_jamo.filter((it) => Boolean(glyphs[it.key])).length : 0;
  const readyPct = Math.min(100, Math.round((quickDoneCount / 67) * 100));
  const dna = activeProject.style_dna;

  const steps = [
    {
      num: '01',
      title: '문장 작성실 (골든 5줄)',
      desc: '자연스러운 문장을 쓰면 한글 자소·영문·숫자와 개인 필체 DNA가 자동 추출됩니다.',
      status: dna?.calibrated ? 'DNA 계측 완료' : '가장 빠른 시작',
      done: Boolean(dna?.calibrated),
      to: `${base}/sentence`,
      cta: '문장 쓰기',
      icon: Wand2,
    },
    {
      num: '02',
      title: '자소·글자 공방',
      desc: '기본 67자소, 문맥별 8벌식 344자소 및 마음에 안 드는 개별 글자를 정밀 수정합니다.',
      status: `${quickDoneCount} / 67 기본 자소`,
      done: quickDoneCount >= 67,
      to: `${base}/glyphs`,
      cta: '공방 열기',
      icon: PenTool,
    },
    {
      num: '03',
      title: '라이브 시편실',
      desc: '자유 문장·워터폴·책/포스터 목업에서 실시간으로 감상하고 굵기·자간·흔들림을 조율합니다.',
      status: '실시간 <300ms',
      done: quickDoneCount >= 67,
      to: `${base}/playground`,
      cta: '시편 감상',
      icon: Eye,
    },
    {
      num: '04',
      title: '빌드 & 품질 검증실',
      desc: 'OpenType 표준 100점 검증 후 Windows·macOS·웹용 TTF/OTF/WOFF2와 시편 PDF를 받습니다.',
      status: quickDoneCount >= 67 ? '빌드 가능' : '자소 입력 필요',
      done: false,
      to: `${base}/export`,
      cta: '빌드하기',
      icon: Hammer,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Top Studio Hero Banner */}
      <section className="bg-surface rounded-2xl border border-hairline p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col gap-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-vermilion-soft text-vermilion font-bold">
              ACTIVE TYPEFACE
            </span>
            <span className="text-[11px] font-mono text-ink-3">
              {activeProject.family_name_en} · v{activeProject.version}
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
            {activeProject.family_name_ko}
            <span className="text-base sm:text-lg font-sans font-medium text-ink-3 ml-3">
              {activeProject.name}
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-ink-2 leading-relaxed">
            {quickDoneCount >= 67
              ? '기본 자소 67개가 모두 준비되었습니다! 라이브 시편실에서 스타일을 다듬거나 바로 11,172자 완성형 폰트로 빌드할 수 있습니다.'
              : '기본 자소 67개를 채우면 현대 한글 11,172자가 8벌식 규칙으로 자동 조합됩니다. 문장 작성실이나 종이 스캔실로 빠르게 시작해 보세요.'}
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-3 shrink-0">
          <div className="w-full sm:w-64 p-3.5 rounded-xl bg-paper border border-hairline">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-ink-2">11,172자 조합 준비율</span>
              <span className="font-mono font-bold text-ink tabular-nums">
                {quickDoneCount} / 67 ({readyPct}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-muted overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  readyPct >= 100 ? 'bg-jade' : 'bg-vermilion'
                }`}
                style={{ width: `${readyPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {quickDoneCount < 67 && (
              <button
                type="button"
                onClick={() => void seedMissingDemo()}
                className="px-3.5 py-2 rounded-xl border border-ochre/35 bg-ochre-soft text-ochre hover:bg-ochre/15 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" /> 빈 자소 데모 채우기
              </button>
            )}
            <Link
              to={`${base}/playground`}
              className="px-4 py-2 rounded-xl border border-hairline bg-surface hover:bg-surface-muted text-ink text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Eye className="w-3.5 h-3.5" /> 라이브 시편실
            </Link>
            <Link
              to={`${base}/sentence`}
              className="px-4 py-2 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              문장 작성 시작 <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4-Stage Workflow Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {steps.map(({ num, title, desc, status, done, to, cta, icon: Icon }) => (
          <Link
            key={num}
            to={to}
            className="group bg-surface rounded-2xl border border-hairline hover:border-ink/45 p-5 flex flex-col justify-between gap-4 transition hover:-translate-y-0.5"
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-vermilion">{num}</span>
                <span
                  className={`text-[10.5px] font-mono px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1 ${
                    done
                      ? 'bg-jade-soft text-jade'
                      : 'bg-paper border border-hairline text-ink-2'
                  }`}
                >
                  {done && <CheckCircle2 className="w-3 h-3" />}
                  {status}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Icon className="w-4 h-4 text-ink-2 group-hover:text-vermilion transition" />
                <h2 className="text-sm font-bold text-ink">{title}</h2>
              </div>
              <p className="text-xs text-ink-2 leading-relaxed">{desc}</p>
            </div>

            <div className="pt-3 border-t border-hairline flex items-center justify-between text-xs font-bold text-ink group-hover:text-vermilion transition">
              <span>{cta}</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        ))}
      </section>

      {/* Lower Detail Grid: Glyph Breakdown + Style DNA + Auxiliary Channels */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Glyph Inventory */}
        <div className="lg:col-span-5 bg-surface rounded-2xl border border-hairline p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">글리프 구성 현황</h3>
            <span className="font-mono text-xs text-ink-3 tabular-nums">총 {totalGlyphs}개 저장</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { label: 'Quick 기본 자소', val: `${quickDoneCount} / 67`, sub: '초19 · 중21 · 종27' },
              { label: 'Pro 8벌식 자소', val: `${proDone} / 344`, sub: '문맥별 정밀 제어' },
              { label: '영문 · 숫자 · 기호', val: `${asciiDone} / ${catalog?.ascii.length ?? 108}`, sub: 'ASCII + 문장부호' },
              { label: '개별 글자 덮어쓰기', val: `${overrideKeySet.size}자`, sub: '직접 필기 우선 반영' },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-xl bg-paper border border-hairline flex flex-col gap-1"
              >
                <span className="text-[11px] font-medium text-ink-2">{item.label}</span>
                <span className="font-mono text-lg font-bold text-ink tabular-nums">{item.val}</span>
                <span className="text-[10.5px] text-ink-3">{item.sub}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Personal Style DNA */}
        <div className="lg:col-span-4 bg-obsidian text-paper rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-mono font-bold text-vermilion inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> PERSONAL STYLE DNA
              </span>
              <span className="text-[10px] font-mono text-stone-400">
                {dna?.calibrated ? `${dna.sample_count}자 분석됨` : '미측정'}
              </span>
            </div>
            <h3 className="text-sm font-bold">측정된 내 필체 프로필</h3>
            <p className="text-[11.5px] text-stone-400 mt-1 leading-relaxed">
              {dna?.calibrated
                ? '문장 작성실에서 추출한 비율·기울기·여백감이 전체 11,172자 조합에 반영됩니다.'
                : '문장 작성실에서 1줄 이상 작성하고 분석하면 고유 필체 비율이 자동 계측됩니다.'}
            </p>
          </div>

          {dna?.calibrated ? (
            <div className="grid grid-cols-3 gap-2 font-mono">
              <div className="bg-white/5 border border-white/10 rounded-xl p-2.5">
                <div className="text-[10px] text-stone-400">종횡비</div>
                <div className="text-sm font-bold mt-0.5">{dna.aspect_ratio.toFixed(2)}</div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-2.5">
                <div className="text-[10px] text-stone-400">여백밀도</div>
                <div className="text-sm font-bold mt-0.5">{Math.round(dna.fill_scale * 100)}%</div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-2.5">
                <div className="text-[10px] text-stone-400">기울기</div>
                <div className="text-sm font-bold mt-0.5">
                  {dna.baseline_slope_deg > 0 ? '+' : ''}
                  {dna.baseline_slope_deg.toFixed(1)}°
                </div>
              </div>
            </div>
          ) : (
            <Link
              to={`${base}/sentence`}
              className="py-2.5 px-4 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
            >
              문장 작성으로 DNA 계측하기 <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {/* Auxiliary Tools: Paper Scan, Tablet QR, AI Bridge */}
        <div className="lg:col-span-3 bg-surface rounded-2xl border border-hairline p-5 flex flex-col justify-between gap-3">
          <h3 className="text-sm font-bold text-ink">확장 입력 · 연동</h3>
          <div className="flex flex-col gap-2">
            <Link
              to={`${base}/scan`}
              className="p-3 rounded-xl bg-paper hover:bg-surface-muted border border-hairline flex items-center justify-between text-xs font-semibold text-ink transition"
            >
              <span className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-vermilion" /> A4 종이 템플릿 스캔
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-ink-3" />
            </Link>
            <button
              type="button"
              onClick={() => setShowQr(true)}
              className="p-3 rounded-xl bg-paper hover:bg-surface-muted border border-hairline flex items-center justify-between text-xs font-semibold text-ink transition cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-cobalt" /> 아이패드 · 갤럭시탭 QR
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-ink-3" />
            </button>
            <Link
              to={`${base}/ai`}
              className="p-3 rounded-xl bg-paper hover:bg-surface-muted border border-hairline flex items-center justify-between text-xs font-semibold text-ink transition"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-ochre" /> Colab AI 브릿지
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-ink-3" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
