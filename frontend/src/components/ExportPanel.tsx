import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FileCheck2,
  Hammer,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { BuildResult, ProjectMeta, StyleSettings } from '../types';

interface ExportPanelProps {
  project: ProjectMeta;
  style: StyleSettings;
  onUpdateMeta: (patch: Partial<ProjectMeta>) => Promise<void>;
  onImportProjectZip: (file: File) => Promise<void>;
}

const CHARSET_OPTIONS: {
  id: 'ksx1001' | 'ksx2780' | 'full_11172' | 'ascii';
  title: string;
  desc: string;
  badge: string;
}[] = [
  { id: 'ksx1001', title: 'KS X 1001 상용 완성형', desc: '한글 2,350자 + 영문/숫자/기호', badge: '~3초' },
  { id: 'ksx2780', title: '확장 실용 2,780자', desc: '상용 2,350자 + 신조어/확장 430자', badge: '~4초' },
  { id: 'full_11172', title: '현대 한글 전체 (가~힣)', desc: '11,172자 전부 (깨짐 0% 보장)', badge: '~8~13초' },
  { id: 'ascii', title: '영문·숫자·기호 전용', desc: 'ASCII 94자 초경량 폰트', badge: '<1초' },
];

export const ExportPanel: React.FC<ExportPanelProps> = ({
  project,
  style,
  onUpdateMeta,
  onImportProjectZip,
}) => {
  const [familyKo, setFamilyKo] = useState(project.family_name_ko);
  const [familyEn, setFamilyEn] = useState(project.family_name_en);
  const [styleName, setStyleName] = useState(project.style_name);
  const [author, setAuthor] = useState(project.author);
  const [version, setVersion] = useState(project.version);
  const [licenseText, setLicenseText] = useState(project.license_text);

  const [charset, setCharset] = useState<'ascii' | 'ksx1001' | 'ksx2780' | 'full_11172'>('ksx1001');
  const [buildMode, setBuildMode] = useState<'flatten' | 'composite'>('flatten');
  const [formats, setFormats] = useState<Set<'ttf' | 'otf' | 'woff2'>>(
    new Set(['ttf', 'otf', 'woff2'])
  );
  const [includeSpecimen, setIncludeSpecimen] = useState(true);

  const [building, setBuilding] = useState(false);
  const [buildResult, setBuildResult] = useState<BuildResult | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      await onUpdateMeta({
        family_name_ko: familyKo,
        family_name_en: familyEn,
        style_name: styleName,
        author,
        version,
        license_text: licenseText,
        style,
      });
      const res = await api.buildFont(project.id, {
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
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Configuration */}
      <div className="lg:col-span-6 flex flex-col gap-4">
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Hammer className="w-5 h-5 text-amber-600" />
            <h2 className="text-base font-bold text-stone-900">폰트 메타데이터 & 빌드 옵션</h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-stone-700">한글 폰트명 (Windows/HWP)</span>
              <input
                value={familyKo}
                onChange={(e) => setFamilyKo(e.target.value)}
                className="px-3 py-2 rounded-lg border border-stone-300 focus:border-stone-900 outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-stone-700">영문 패밀리명 (파일명/CSS)</span>
              <input
                value={familyEn}
                onChange={(e) => setFamilyEn(e.target.value)}
                className="px-3 py-2 rounded-lg border border-stone-300 focus:border-stone-900 outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-stone-700">제작자</span>
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="px-3 py-2 rounded-lg border border-stone-300 focus:border-stone-900 outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-stone-700">스타일</span>
                <input
                  value={styleName}
                  onChange={(e) => setStyleName(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-stone-300 outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-stone-700">버전</span>
                <input
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-stone-300 outline-none"
                />
              </label>
            </div>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="font-semibold text-stone-700">라이선스</span>
              <input
                value={licenseText}
                onChange={(e) => setLicenseText(e.target.value)}
                className="px-3 py-2 rounded-lg border border-stone-300 outline-none"
              />
            </label>
          </div>

          {/* Charset Selector */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-stone-700">지원 문자 범위</span>
            <div className="grid grid-cols-2 gap-2">
              {CHARSET_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCharset(opt.id)}
                  className={`p-3 rounded-xl border text-left transition ${
                    charset === opt.id
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 hover:border-stone-400 bg-white text-stone-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{opt.title}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                        charset === opt.id ? 'bg-amber-500 text-stone-950' : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {opt.badge}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] mt-1 ${
                      charset === opt.id ? 'text-stone-300' : 'text-stone-500'
                    }`}
                  >
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Build Mode + Formats */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="flex flex-col gap-1.5">
              <span className="font-semibold text-stone-700">윤곽선 빌드 방식</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setBuildMode('flatten')}
                  className={`flex-1 py-2 px-2 rounded-lg border font-medium ${
                    buildMode === 'flatten'
                      ? 'bg-amber-50 border-amber-500 text-amber-900'
                      : 'border-stone-200 text-stone-600'
                  }`}
                >
                  Flatten (최대 호환)
                </button>
                <button
                  type="button"
                  onClick={() => setBuildMode('composite')}
                  className={`flex-1 py-2 px-2 rounded-lg border font-medium ${
                    buildMode === 'composite'
                      ? 'bg-amber-50 border-amber-500 text-amber-900'
                      : 'border-stone-200 text-stone-600'
                  }`}
                >
                  Composite (초경량)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-semibold text-stone-700">출력 포맷</span>
              <div className="flex gap-1.5">
                {(['ttf', 'otf', 'woff2'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => toggleFormat(fmt)}
                    className={`flex-1 py-2 rounded-lg border font-mono uppercase font-semibold ${
                      formats.has(fmt)
                        ? 'bg-stone-900 border-stone-900 text-white'
                        : 'border-stone-200 text-stone-500'
                    }`}
                  >
                    .{fmt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-stone-700">
            <input
              type="checkbox"
              checked={includeSpecimen}
              onChange={(e) => setIncludeSpecimen(e.target.checked)}
              className="accent-stone-900"
            />
            <span>폰트 시편 PDF 및 30자 충돌 QA 시트 PNG 함께 생성</span>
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
            className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {building ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> 폰트 컴파일 & 자동 검증 중...
              </>
            ) : (
              <>
                <Hammer className="w-4 h-4" /> 폰트 빌드 & 품질 검증 실행
              </>
            )}
          </button>
        </div>

        {/* Project Backup & Restore */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-stone-700" />
            <h3 className="text-sm font-bold text-stone-900">프로젝트 백업 / 복원 (.hfont.zip)</h3>
          </div>
          <p className="text-xs text-stone-500">
            빌드할 때마다 백엔드 <code>backups/</code>에 자동 스냅샷이 저장되며, 아래 버튼으로
            원본 손글씨 벡터를 수동 백업하거나 다른 PC로 옮길 수 있습니다.
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/projects/${encodeURIComponent(project.id)}/export-zip`}
              className="px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> 프로젝트 백업 다운로드
            </a>
            <label className="px-3.5 py-2 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> .hfont.zip 복원 불러오기
              <input
                type="file"
                accept=".zip"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onImportProjectZip(f);
                }}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Right: Build Result, Validation Scorecard, QA Sheet */}
      <div className="lg:col-span-6 flex flex-col gap-4">
        {!buildResult ? (
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-10 text-center flex flex-col items-center justify-center gap-3 min-h-[420px]">
            <ShieldCheck className="w-12 h-12 text-stone-300" />
            <h3 className="text-sm font-bold text-stone-700">빌드 및 검증 결과가 여기에 표시됩니다</h3>
            <p className="text-xs text-stone-500 max-w-sm">
              왼쪽에서 문자 범위와 포맷을 선택하고 빌드를 실행하면, 자동 Font Validator가 OpenType
              테이블·한글 매핑률·윤곽선 무결성을 검사한 뒤 다운로드 링크를 생성합니다.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col gap-4">
            {/* Telemetry Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    빌드 완료 · 검증 점수 {buildResult.validation.score}/100
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    소요 시간 {(buildResult.duration_ms / 1000).toFixed(2)}초 · 피크 메모리{' '}
                    {buildResult.peak_memory_mb}MB · 총 {buildResult.validation.total_glyphs.toLocaleString()}
                    글리프
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  buildResult.validation.passed
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {buildResult.validation.passed ? 'ALL CHECKS PASSED' : 'REVIEW NEEDED'}
              </span>
            </div>

            {/* Download Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {buildResult.artifacts.map((art) => (
                <a
                  key={art.format}
                  href={art.download_url}
                  download={art.filename}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Download className="w-4 h-4 text-amber-400 shrink-0" />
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
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold"
                >
                  <span className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-amber-700" /> 폰트 시편 PDF 보기
                  </span>
                  <span>A4</span>
                </a>
              )}
            </div>

            {/* Validation Checks */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-stone-700">자동 Font Validator 리포트</span>
              {buildResult.validation.checks.map((chk, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-stone-50 border border-stone-200/70 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-stone-800">
                    {chk.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    {chk.name}
                  </span>
                  <span className="text-[11px] text-stone-500 font-mono">{chk.detail}</span>
                </div>
              ))}
            </div>

            {/* 30-char QA Contact Sheet Preview */}
            {buildResult.qa_sheet_png_url && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-stone-700">
                  대표 30자 한글 조합 시각 회귀 검증 (QA Contact Sheet)
                </span>
                <img
                  src={buildResult.qa_sheet_png_url}
                  alt="30-char QA sheet"
                  className="w-full rounded-xl border border-stone-200"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
