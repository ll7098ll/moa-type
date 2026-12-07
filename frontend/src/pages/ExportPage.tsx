import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Archive,
  CheckCircle2,
  Download,
  FileCheck2,
  Hammer,
  HardDrive,
  Maximize2,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { useStudio } from '../context/StudioContext';
import type { BuildResult } from '../types';

const CHARSET_OPTIONS: {
  id: 'ksx1001' | 'ksx2780' | 'full_11172' | 'ascii';
  title: string;
  desc: string;
  badge: string;
}[] = [
  { id: 'ksx1001', title: 'KS X 1001 상용 완성형', desc: '한글 2,350자 + 영문·숫자·기호', badge: '~3초' },
  { id: 'ksx2780', title: '확장 실용 2,780자', desc: '상용 2,350자 + 신조어/확장 430자', badge: '~4초' },
  { id: 'full_11172', title: '현대 한글 전체 (가~힣)', desc: '11,172자 전부 (깨짐 0% 보장)', badge: '~10초' },
  { id: 'ascii', title: '영문·숫자·기호 전용', desc: 'ASCII 94자 초경량 폰트', badge: '<1초' },
];

export const ExportPage: React.FC = () => {
  const { activeProject, style, updateProjectMeta, importProjectZip } = useStudio();
  const navigate = useNavigate();

  const [familyKo, setFamilyKo] = useState(activeProject?.family_name_ko ?? '');
  const [familyEn, setFamilyEn] = useState(activeProject?.family_name_en ?? '');
  const [styleName, setStyleName] = useState(activeProject?.style_name ?? 'Regular');
  const [author, setAuthor] = useState(activeProject?.author ?? '');
  const [version, setVersion] = useState(activeProject?.version ?? '1.0');
  const [licenseText, setLicenseText] = useState(activeProject?.license_text ?? '');

  useEffect(() => {
    if (!activeProject) return;
    setFamilyKo(activeProject.family_name_ko);
    setFamilyEn(activeProject.family_name_en);
    setStyleName(activeProject.style_name);
    setAuthor(activeProject.author);
    setVersion(activeProject.version);
    setLicenseText(activeProject.license_text);
  }, [activeProject]);

  const [charset, setCharset] = useState<'ascii' | 'ksx1001' | 'ksx2780' | 'full_11172'>('ksx1001');
  const [buildMode, setBuildMode] = useState<'flatten' | 'composite'>('flatten');
  const [formats, setFormats] = useState<Set<'ttf' | 'otf' | 'woff2'>>(
    new Set(['ttf', 'otf', 'woff2'])
  );
  const [includeSpecimen, setIncludeSpecimen] = useState(true);

  const [building, setBuilding] = useState(false);
  const [buildResult, setBuildResult] = useState<BuildResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (!activeProject) return null;

  const toggleFormat = (fmt: 'ttf' | 'otf' | 'woff2') => {
    setFormats((prev) => {
      const next = new Set(prev);
      if (next.has(fmt) && next.size > 1) next.delete(fmt);
      else next.add(fmt);
      return next;
    });
  };

  const handleBuild = async () => {
    setBuilding(true);
    setError(null);
    try {
      await updateProjectMeta({
        family_name_ko: familyKo,
        family_name_en: familyEn,
        style_name: styleName,
        author,
        version,
        license_text: licenseText,
        style,
      });
      const res = await api.buildFont(activeProject.id, {
        charset,
        formats: Array.from(formats),
        build_mode: buildMode,
        include_specimen: includeSpecimen,
        style,
      });
      setBuildResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '폰트 빌드에 실패했습니다.');
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-xl font-bold text-ink">빌드 &amp; 품질 검증실</h1>
        <p className="text-xs text-ink-3 mt-0.5">
          설치 가능한 TrueType/OpenType/WOFF2 폰트를 컴파일하고 Windows·macOS·아래아한글 표준 호환성을 자동 검증합니다.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Metadata, Options & Backup */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          <div className="bg-surface rounded-2xl border border-hairline p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Hammer className="w-4 h-4 text-vermilion" />
              <h2 className="text-sm font-bold text-ink">폰트 메타데이터 &amp; 빌드 옵션</h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-ink-2">한글 폰트명 (Windows/HWP)</span>
                <input
                  value={familyKo}
                  onChange={(e) => setFamilyKo(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-hairline bg-paper/60 outline-none focus:border-ink"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-ink-2">영문 패밀리명 (파일/CSS)</span>
                <input
                  value={familyEn}
                  onChange={(e) => setFamilyEn(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-hairline bg-paper/60 font-mono outline-none focus:border-ink"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-ink-2">제작자</span>
                <input
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-hairline bg-paper/60 outline-none focus:border-ink"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-ink-2">스타일</span>
                  <input
                    value={styleName}
                    onChange={(e) => setStyleName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-hairline bg-paper/60 outline-none focus:border-ink"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-ink-2">버전</span>
                  <input
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-hairline bg-paper/60 font-mono outline-none focus:border-ink"
                  />
                </label>
              </div>
              <label className="col-span-2 flex flex-col gap-1">
                <span className="font-semibold text-ink-2">라이선스</span>
                <input
                  value={licenseText}
                  onChange={(e) => setLicenseText(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-hairline bg-paper/60 outline-none focus:border-ink"
                />
              </label>
            </div>

            {/* Charset Selector */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-ink-2">지원 문자 범위</span>
              <div className="grid grid-cols-2 gap-2">
                {CHARSET_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCharset(opt.id)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      charset === opt.id
                        ? 'border-ink bg-ink text-paper'
                        : 'border-hairline hover:border-ink/40 bg-paper/50 text-ink'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold">{opt.title}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                          charset === opt.id
                            ? 'bg-vermilion text-white'
                            : 'bg-surface border border-hairline text-ink-3'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    </div>
                    <div
                      className={`text-[10.5px] mt-1 ${
                        charset === opt.id ? 'text-stone-300' : 'text-ink-3'
                      }`}
                    >
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Build Mode & Formats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex flex-col gap-1.5">
                <span className="font-semibold text-ink-2">윤곽선 빌드 방식</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBuildMode('flatten')}
                    className={`flex-1 py-2 px-2 rounded-xl border font-semibold cursor-pointer transition ${
                      buildMode === 'flatten'
                        ? 'bg-vermilion-soft border-vermilion/50 text-vermilion'
                        : 'border-hairline text-ink-2'
                    }`}
                  >
                    Flatten (최대 호환)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuildMode('composite')}
                    className={`flex-1 py-2 px-2 rounded-xl border font-semibold cursor-pointer transition ${
                      buildMode === 'composite'
                        ? 'bg-vermilion-soft border-vermilion/50 text-vermilion'
                        : 'border-hairline text-ink-2'
                    }`}
                  >
                    Composite (초경량)
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-semibold text-ink-2">출력 포맷</span>
                <div className="flex gap-1.5">
                  {(['ttf', 'otf', 'woff2'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => toggleFormat(fmt)}
                      className={`flex-1 py-2 rounded-xl border font-mono uppercase font-bold cursor-pointer transition ${
                        formats.has(fmt)
                          ? 'bg-ink border-ink text-paper'
                          : 'border-hairline text-ink-3'
                      }`}
                    >
                      .{fmt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-ink-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSpecimen}
                onChange={(e) => setIncludeSpecimen(e.target.checked)}
                className="accent-ink"
              />
              <span>A4 폰트 시편 PDF 및 30자 충돌 QA 시트 PNG 함께 생성</span>
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleBuild}
              disabled={building}
              className="w-full py-3.5 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white font-bold text-sm shadow-sm disabled:opacity-50 inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {building ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> 폰트 컴파일 &amp; 자동 검증 중...
                </>
              ) : (
                <>
                  <Hammer className="w-4 h-4" /> 폰트 빌드 &amp; 품질 검증 실행
                </>
              )}
            </button>
          </div>

          {/* Backup & Restore Card */}
          <div className="bg-surface rounded-2xl border border-hairline p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Archive className="w-4 h-4 text-ink-2" />
              <h3 className="text-sm font-bold text-ink">프로젝트 백업 / 복원 (.hfont.zip)</h3>
            </div>
            <p className="text-xs text-ink-3 leading-relaxed">
              빌드 시 <code>backups/</code>에 자동 스냅샷이 저장됩니다. 원본 벡터 전체를 백업하거나 다른 PC로 옮길 수 있습니다.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={`/api/projects/${encodeURIComponent(activeProject.id)}/export-zip`}
                className="px-3.5 py-2 rounded-xl bg-ink hover:bg-obsidian text-paper text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5 text-vermilion" /> 백업 다운로드
              </a>
              <label className="px-3.5 py-2 rounded-xl border border-hairline hover:bg-surface-muted text-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5" /> .hfont.zip 복원 불러오기
                <input
                  type="file"
                  accept=".zip"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const restored = await importProjectZip(f);
                      navigate(`/studio/${encodeURIComponent(restored.id)}/overview`);
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right: Foundry Quality Certificate Scorecard */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          {!buildResult ? (
            <div className="bg-surface rounded-2xl border border-hairline p-10 text-center flex flex-col items-center justify-center gap-3 min-h-[460px]">
              <div className="w-14 h-14 rounded-2xl bg-paper border border-hairline flex items-center justify-center text-ink-3">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <h3 className="font-display text-lg font-bold text-ink">품질 검증 성적표 대기 중</h3>
              <p className="text-xs text-ink-3 max-w-sm leading-relaxed">
                왼쪽에서 문자 범위와 포맷을 선택하고 빌드를 실행하면, 자동 Font Validator가
                OpenType 테이블·한글 매핑률·윤곽선 무결성을 검증한 뒤 다운로드 패키지를 발급합니다.
              </p>
            </div>
          ) : (
            <div className="bg-surface rounded-2xl border border-hairline overflow-hidden flex flex-col">
              {/* Certificate Dark Header */}
              <div className="p-5 bg-obsidian text-paper flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-jade/20 border border-jade/40 text-jade flex items-center justify-center font-mono text-lg font-black tabular-nums">
                    {buildResult.validation.score}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="w-4 h-4 text-jade" />
                      <h3 className="text-sm font-bold">
                        폰트 빌드 완료 · 검증 {buildResult.validation.score}/100점
                      </h3>
                    </div>
                    <p className="text-[11px] font-mono text-stone-400 mt-0.5">
                      {(buildResult.duration_ms / 1000).toFixed(2)}s · {buildResult.peak_memory_mb}MB ·{' '}
                      {buildResult.validation.total_glyphs.toLocaleString()} glyphs
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold ${
                    buildResult.validation.passed
                      ? 'bg-jade text-white'
                      : 'bg-ochre text-white'
                  }`}
                >
                  {buildResult.validation.passed ? 'ALL CHECKS PASSED' : 'REVIEW NEEDED'}
                </span>
              </div>

              <div className="p-5 flex flex-col gap-5">
                {/* Download Artifacts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {buildResult.artifacts.map((art) => (
                    <a
                      key={art.format}
                      href={art.download_url}
                      download={art.filename}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-ink hover:bg-obsidian text-paper text-xs font-semibold transition"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Download className="w-4 h-4 text-vermilion shrink-0" />
                        <span className="truncate">{art.filename}</span>
                      </span>
                      <span className="font-mono text-[11px] text-stone-300 shrink-0 ml-2">
                        {(art.size_bytes / 1024).toFixed(0)} KB
                      </span>
                    </a>
                  ))}
                  {buildResult.specimen_pdf_url && (
                    <a
                      href={buildResult.specimen_pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-vermilion/40 bg-vermilion-soft hover:bg-vermilion/15 text-vermilion text-xs font-bold transition"
                    >
                      <span className="flex items-center gap-2">
                        <HardDrive className="w-4 h-4" /> A4 폰트 시편 PDF 보기
                      </span>
                      <span className="font-mono text-[10.5px]">PDF</span>
                    </a>
                  )}
                </div>

                {/* Validation Checklist */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-ink">자동 Font Validator 리포트</span>
                  {buildResult.validation.checks.map((chk, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-paper border border-hairline text-xs"
                    >
                      <span className="flex items-center gap-2 font-medium text-ink">
                        {chk.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-jade shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                        {chk.name}
                      </span>
                      <span className="text-[11px] text-ink-3 font-mono">{chk.detail}</span>
                    </div>
                  ))}
                </div>

                {/* 30-char QA Contact Sheet with Lightbox */}
                {buildResult.qa_sheet_png_url && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-ink">
                        대표 30자 한글 조합 시각 검증 (QA Contact Sheet)
                      </span>
                      <button
                        type="button"
                        onClick={() => setLightboxOpen(true)}
                        className="text-[11px] text-vermilion font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" /> 크게 보기
                      </button>
                    </div>
                    <img
                      src={buildResult.qa_sheet_png_url}
                      alt="30-char QA sheet"
                      onClick={() => setLightboxOpen(true)}
                      className="w-full rounded-xl border border-hairline cursor-zoom-in hover:opacity-95 transition"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* QA Sheet Lightbox */}
      {lightboxOpen && buildResult?.qa_sheet_png_url && (
        <div
          className="fixed inset-0 z-50 bg-obsidian/80 backdrop-blur-xs flex items-center justify-center p-6"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="relative max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="absolute -top-10 right-0 text-paper hover:text-vermilion inline-flex items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <X className="w-4 h-4" /> 닫기
            </button>
            <img
              src={buildResult.qa_sheet_png_url}
              alt="30-char QA sheet zoomed"
              className="w-full rounded-2xl border border-white/15 bg-white shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
