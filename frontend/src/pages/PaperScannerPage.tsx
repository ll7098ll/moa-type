import React, { useState } from 'react';
import { Link } from 'react-router';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import { useStudio } from '../context/StudioContext';
import type { GlyphRecord, PaperTemplateType, ScanResponse } from '../types';

const TEMPLATE_OPTIONS: {
  id: PaperTemplateType;
  label: string;
  desc: string;
  pages: number;
  recommended?: boolean;
}[] = [
  { id: 'golden_5line', label: '골든 5줄 풀세트', desc: '한글·영문·숫자·기호 한 번에 (A4 4장)', pages: 4, recommended: true },
  { id: 'quick_jamo', label: 'Quick 자소 (67개)', desc: '초성19+중성21+종성27 (A4 2장)', pages: 2 },
  { id: 'pro_jamo', label: 'Pro 8벌식 (344개)', desc: '문맥별 정밀 8벌식 자소 (A4 10장)', pages: 10 },
  { id: 'ascii', label: '영문·숫자·기호 (108개)', desc: 'ASCII + 한국어 문장부호 (A4 4장)', pages: 4 },
  { id: 'ai_50', label: 'AI 50자 샘플', desc: 'Colab AI 학습용 균형 50자 (A4 2장)', pages: 2 },
];

export const PaperScannerPage: React.FC = () => {
  const { activeProject, reloadActiveProject, flash } = useStudio();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [templateType, setTemplateType] = useState<PaperTemplateType>('golden_5line');
  const [pageIndex, setPageIndex] = useState(0);
  const [thresholdBias, setThresholdBias] = useState(10);
  const [file, setFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ScanResponse | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [manualCorners, setManualCorners] = useState<number[][]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!activeProject) return null;

  const selectedTpl = TEMPLATE_OPTIONS.find((t) => t.id === templateType)!;
  const base = `/studio/${encodeURIComponent(activeProject.id)}`;

  const runScan = async (targetFile: File, corners?: number[][], bias = thresholdBias) => {
    setScanning(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.scanTemplate({
        file: targetFile,
        templateType,
        pageIndex,
        thresholdBias: bias,
        manualCorners: corners,
      });
      setResult(res);
      const autoSelected = new Set(res.cells.filter((c) => c.has_ink).map((c) => c.key));
      setSelectedKeys(autoSelected);
      if (res.needs_manual_corners) {
        setManualCorners([]);
        setStep(2);
      } else {
        setStep(3);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '스캔 분석에 실패했습니다.');
    } finally {
      setScanning(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setManualCorners([]);
    void runScan(f);
  };

  const handleManualCornerClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!file || manualCorners.length >= 4) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Number(((e.clientX - rect.left) / rect.width).toFixed(4));
    const ny = Number(((e.clientY - rect.top) / rect.height).toFixed(4));
    const next = [...manualCorners, [nx, ny]];
    setManualCorners(next);
    if (next.length === 4) {
      void runScan(file, next);
    }
  };

  const toggleCell = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleImportSelected = async () => {
    if (!result) return;
    const chosen: GlyphRecord[] = result.cells
      .filter((c) => selectedKeys.has(c.key) && c.svg_paths.length > 0)
      .map((c) => ({
        key: c.key,
        label: c.label,
        category: c.category,
        strokes: [],
        svg_paths: c.svg_paths,
        source: 'scan',
      }));
    if (chosen.length === 0) return;

    setImporting(true);
    try {
      const resp = await api.saveGlyphsBatch(activeProject.id, chosen);
      await reloadActiveProject();
      const msg = `${resp.saved}개 손글씨 벡터를 프로젝트에 가져왔습니다!`;
      setStatusMsg(msg);
      flash(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : '가져오기 실패');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header + 3-Step Wizard Bar */}
      <div className="bg-surface rounded-2xl border border-hairline p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-ink">종이 템플릿 스캔실</h1>
            <p className="text-xs text-ink-3 mt-0.5">
              만년필·볼펜·사인펜으로 종이에 직접 쓴 손글씨를 ArUco 원근 보정과 vtracer 곡선 벡터화로 자동 추출합니다.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-paper border border-hairline text-ink-2">
            선택 템플릿: <strong className="text-ink">{selectedTpl.label}</strong>
          </span>
        </div>

        {/* 3-Step Horizontal Stepper */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {[
            { num: 1 as const, label: 'A4 템플릿 PDF 인쇄', sub: 'ArUco 마커 + 하늘색 가이드' },
            { num: 2 as const, label: '사진/스캔 업로드 & 보정', sub: '자동 원근 보정 · 수동 폴백' },
            { num: 3 as const, label: '추출 셀 검수 & 임포트', sub: '벡터 미리보기 · 일괄 반영' },
          ].map(({ num, label, sub }) => {
            const active = step === num;
            const disabled = num === 3 && (!result || result.needs_manual_corners);
            return (
              <button
                key={num}
                type="button"
                disabled={disabled}
                onClick={() => setStep(num)}
                className={`p-3 rounded-xl border text-left transition flex items-center gap-3 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-ink border-ink text-paper'
                    : 'bg-paper/70 border-hairline text-ink hover:border-ink/40'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                    active ? 'bg-vermilion text-white' : 'bg-surface border border-hairline text-ink-2'
                  }`}
                >
                  0{num}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{label}</div>
                  <div className={`text-[10.5px] truncate ${active ? 'text-stone-300' : 'text-ink-3'}`}>
                    {sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: Select & Download A4 PDF Template */}
      {step === 1 && (
        <div className="bg-surface rounded-2xl border border-hairline p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-vermilion" />
              <h2 className="text-base font-bold text-ink">1단계. 인쇄할 A4 템플릿 선택</h2>
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 rounded-xl bg-ink hover:bg-obsidian text-paper text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              이미 작성했어요 → 업로드 단계로 <ArrowRight className="w-3.5 h-3.5 text-vermilion" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {TEMPLATE_OPTIONS.map((tpl) => {
              const selected = templateType === tpl.id;
              return (
                <div
                  key={tpl.id}
                  onClick={() => {
                    setTemplateType(tpl.id);
                    setPageIndex(0);
                  }}
                  className={`rounded-2xl border p-4 cursor-pointer transition flex flex-col justify-between gap-4 ${
                    selected
                      ? 'border-ink bg-paper ring-1 ring-ink'
                      : 'border-hairline bg-surface hover:border-ink/40'
                  }`}
                >
                  <div className="flex flex-col gap-1.5">
                    {tpl.recommended && (
                      <span className="self-start text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-vermilion-soft text-vermilion">
                        RECOMMENDED
                      </span>
                    )}
                    <div className="font-bold text-sm text-ink">{tpl.label}</div>
                    <div className="text-[11px] text-ink-3 leading-snug">{tpl.desc}</div>
                  </div>
                  <a
                    href={`/api/templates/${tpl.id}/pdf?project_name=${encodeURIComponent(activeProject.name)}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-ink hover:bg-obsidian text-paper text-xs font-semibold transition"
                  >
                    <Download className="w-3.5 h-3.5 text-vermilion" /> PDF 다운로드
                  </a>
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded-xl bg-paper border border-hairline text-xs text-ink-2 flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong>촬영 팁:</strong> A4 용지를 100% 배율로 인쇄해 검은 펜으로 작성한 뒤, 네 모서리 사각형 마커가 모두 보이게 정면에서 촬영하세요.
            </span>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="text-vermilion font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              다음 단계(사진 업로드) <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Upload & Deskew */}
      {step === 2 && (
        <div className="bg-surface rounded-2xl border border-hairline p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-vermilion" />
              <h2 className="text-base font-bold text-ink">2단계. 작성한 템플릿 업로드 &amp; 원근 보정</h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-ink-2 font-semibold">
                <span>템플릿</span>
                <select
                  value={templateType}
                  onChange={(e) => {
                    setTemplateType(e.target.value as PaperTemplateType);
                    setPageIndex(0);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-hairline bg-paper text-ink"
                >
                  {TEMPLATE_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-ink-2 font-semibold">
                <span>페이지</span>
                <select
                  value={pageIndex}
                  onChange={(e) => setPageIndex(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg border border-hairline bg-paper text-ink"
                >
                  {Array.from({ length: selectedTpl.pages }, (_, i) => (
                    <option key={i} value={i}>
                      Page {i + 1} / {selectedTpl.pages}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 text-ink-2 font-semibold">
                <span>잉크 감도</span>
                <input
                  type="range"
                  min={-25}
                  max={35}
                  value={thresholdBias}
                  onChange={(e) => setThresholdBias(Number(e.target.value))}
                  className="w-24 atelier-range"
                />
                <span className="w-7 text-right font-mono tabular-nums">{thresholdBias}</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Tablet / Mobile Direct Camera Capture */}
            <label className="flex flex-col items-center justify-center gap-2.5 p-7 border-2 border-dashed border-vermilion/45 hover:border-vermilion rounded-2xl bg-vermilion-soft/35 cursor-pointer transition text-center">
              <div className="w-12 h-12 rounded-2xl bg-vermilion text-white flex items-center justify-center shadow-xs">
                {scanning ? <RefreshCw className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
              </div>
              <span className="text-sm font-bold text-ink">
                {scanning ? '스캔 분석 중...' : '태블릿 · 모바일 카메라로 바로 촬영'}
              </span>
              <span className="text-xs text-ink-2">
                A4 용지의 네 모서리 마커가 모두 보이게 촬영하세요
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {/* File / Photo Library Upload */}
            <label className="flex flex-col items-center justify-center gap-2.5 p-7 border-2 border-dashed border-hairline hover:border-ink/50 rounded-2xl bg-paper/60 cursor-pointer transition text-center">
              <div className="w-12 h-12 rounded-2xl bg-surface border border-hairline flex items-center justify-center text-ink-2">
                {scanning ? <RefreshCw className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
              </div>
              <span className="text-sm font-bold text-ink">
                {file ? `선택됨: ${file.name}` : '사진첩 / 스캔 이미지 파일 선택'}
              </span>
              <span className="text-xs text-ink-3">
                PNG · JPG 업로드 → ArUco 원근 보정 · vtracer 벡터화
              </span>
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {error}
            </div>
          )}

          {/* Plan B Manual 4-Corner Picker */}
          {result?.needs_manual_corners && (
            <div className="rounded-2xl border border-ochre/40 bg-ochre-soft/60 p-5 flex flex-col gap-3">
              <div className="flex items-start gap-2.5 text-xs text-ink">
                <AlertTriangle className="w-4 h-4 text-ochre shrink-0 mt-0.5" />
                <div>
                  <strong>ArUco 마커 자동 감지에 실패했습니다 (Plan B 수동 보정).</strong> 아래 이미지에서
                  네 모서리 마커 중심을 순서대로 클릭해 주세요:{' '}
                  <strong>1) 좌상단 → 2) 우상단 → 3) 우하단 → 4) 좌하단</strong> ({manualCorners.length}/4)
                </div>
              </div>
              <div className="relative inline-block mx-auto max-w-lg border border-hairline rounded-xl overflow-hidden bg-surface">
                <img
                  src={result.original_preview_b64}
                  alt="Manual corner picker"
                  onClick={handleManualCornerClick}
                  className="w-full cursor-crosshair block"
                />
                {manualCorners.map(([nx, ny], idx) => (
                  <div
                    key={idx}
                    style={{ left: `${nx * 100}%`, top: `${ny * 100}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-vermilion text-white text-xs font-bold flex items-center justify-center shadow"
                  >
                    {idx + 1}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 3: Review & Import Cells */}
      {step === 3 && result && !result.needs_manual_corners && (
        <div className="bg-surface rounded-2xl border border-hairline p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-1 rounded-full bg-jade-soft text-jade text-xs font-bold">
                {result.aruco_detected ? 'ArUco 자동 보정 완료' : '수동 보정 완료'} · {result.extracted_count}자 추출
              </span>
              {file && (
                <div className="flex items-center gap-2 text-xs text-ink-2">
                  <span>잉크 감도</span>
                  <input
                    type="range"
                    min={-25}
                    max={35}
                    value={thresholdBias}
                    onChange={(e) => setThresholdBias(Number(e.target.value))}
                    className="w-20 atelier-range"
                  />
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() =>
                      void runScan(file, manualCorners.length === 4 ? manualCorners : undefined)
                    }
                    className="px-2.5 py-1 rounded-lg border border-hairline hover:bg-surface-muted font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${scanning ? 'animate-spin' : ''}`} /> 재추출
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-3 py-2 rounded-xl border border-hairline hover:bg-surface-muted text-xs font-semibold text-ink-2 cursor-pointer"
              >
                다른 페이지 업로드
              </button>
              <button
                type="button"
                onClick={handleImportSelected}
                disabled={importing || selectedKeys.size === 0}
                className="px-4 py-2 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {importing ? '저장 중...' : `선택한 ${selectedKeys.size}개 글자 프로젝트에 가져오기`}
              </button>
            </div>
          </div>

          {statusMsg && (
            <div className="p-3.5 rounded-xl bg-jade-soft border border-jade/30 text-jade text-xs font-semibold flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMsg}
              </span>
              <Link to={`${base}/playground`} className="underline font-bold">
                라이브 시편실에서 확인 →
              </Link>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 flex flex-col gap-2">
              <span className="text-xs font-bold text-ink">원근 보정 시트</span>
              <img
                src={result.warped_preview_b64}
                alt="Deskewed sheet"
                className="w-full rounded-xl border border-hairline bg-paper"
              />
            </div>

            <div className="lg:col-span-8 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-ink">추출 셀 검수 ({selectedKeys.size}개 선택됨)</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedKeys(new Set(result.cells.filter((c) => c.has_ink).map((c) => c.key)))
                    }
                    className="text-ink-2 hover:text-ink underline cursor-pointer"
                  >
                    전체 선택
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedKeys(new Set())}
                    className="text-ink-3 hover:text-ink underline cursor-pointer"
                  >
                    선택 해제
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2 max-h-[520px] overflow-y-auto pr-1">
                {result.cells.map((cell) => {
                  const checked = selectedKeys.has(cell.key);
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      disabled={!cell.has_ink}
                      onClick={() => toggleCell(cell.key)}
                      className={`p-2 rounded-xl border text-left transition flex flex-col items-center gap-1 cursor-pointer ${
                        !cell.has_ink
                          ? 'opacity-35 border-hairline bg-paper cursor-not-allowed'
                          : checked
                          ? 'border-vermilion bg-vermilion-soft/50 ring-1 ring-vermilion'
                          : 'border-hairline bg-surface hover:border-ink/40'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between text-[10.5px]">
                        <span className="font-bold text-ink">{cell.label}</span>
                        <span className="font-mono text-[9.5px] text-ink-3">
                          {cell.has_ink ? `${cell.ink_ratio}%` : '빈 칸'}
                        </span>
                      </div>
                      <img
                        src={cell.preview_b64}
                        alt={cell.label}
                        className="w-16 h-16 object-contain rounded-lg border border-hairline bg-white"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
