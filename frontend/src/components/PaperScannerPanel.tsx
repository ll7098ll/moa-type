import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { GlyphRecord, PaperTemplateType, ScanResponse } from '../types';

interface PaperScannerPanelProps {
  projectId: string;
  projectName: string;
  onImported: () => Promise<void>;
}

const TEMPLATE_OPTIONS: {
  id: PaperTemplateType;
  label: string;
  desc: string;
  pages: number;
}[] = [
  { id: 'golden_5line', label: '★ 골든 5줄 풀세트', desc: '한글·영문·숫자·기호 한 번에 (A4 4장)', pages: 4 },
  { id: 'quick_jamo', label: 'Quick 자소 (67개)', desc: '초성19+중성21+종성27 (A4 2장)', pages: 2 },
  { id: 'pro_jamo', label: 'Pro 8벌식 (344개)', desc: '문맥별 정밀 8벌식 자소 (A4 10장)', pages: 10 },
  { id: 'ascii', label: '영문·숫자·기호 (108개)', desc: 'ASCII + 한국어 문장부호 (A4 4장)', pages: 4 },
  { id: 'ai_50', label: 'AI 50자 샘플', desc: 'Colab AI 학습용 균형 50자 (A4 2장)', pages: 2 },
];

export const PaperScannerPanel: React.FC<PaperScannerPanelProps> = ({
  projectId,
  projectName,
  onImported,
}) => {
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

  const selectedTpl = TEMPLATE_OPTIONS.find((t) => t.id === templateType)!;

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
      const resp = await api.saveGlyphsBatch(projectId, chosen);
      await onImported();
      setStatusMsg(`${resp.saved}개 손글씨 벡터를 프로젝트에 성공적으로 가져왔습니다!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '가져오기 실패');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-5">
      {/* Step 1: Download A4 PDF Template */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="w-5 h-5 text-amber-600" />
          <h2 className="text-base font-bold text-stone-900">
            1단계. A4 종이 템플릿 PDF 다운로드 & 인쇄
          </h2>
        </div>
        <p className="text-xs text-stone-600 mb-4">
          네 모서리에 <strong>ArUco 원근 보정 마커</strong>와 연한 하늘색 가이드가 인쇄됩니다.
          검은색 볼펜·만년필·사인펜으로 작성한 뒤 스캔하거나 스마트폰으로 촬영해 올려주세요.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {TEMPLATE_OPTIONS.map((tpl) => (
            <div
              key={tpl.id}
              onClick={() => {
                setTemplateType(tpl.id);
                setPageIndex(0);
              }}
              className={`rounded-xl border p-3.5 cursor-pointer transition flex flex-col justify-between gap-2 ${
                templateType === tpl.id
                  ? 'border-stone-900 bg-stone-50 ring-1 ring-stone-900'
                  : 'border-stone-200 hover:border-stone-400'
              }`}
            >
              <div>
                <div className="font-bold text-sm text-stone-900">{tpl.label}</div>
                <div className="text-[11px] text-stone-500 mt-0.5">{tpl.desc}</div>
              </div>
              <a
                href={`/api/templates/${tpl.id}/pdf?project_name=${encodeURIComponent(projectName)}`}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" /> PDF 다운로드
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* Step 2: Upload & Process Scan */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-amber-600" />
            <h2 className="text-base font-bold text-stone-900">
              2단계. 작성한 템플릿 사진/스캔 업로드 및 자동 벡터화
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-stone-700 font-medium">
              <span>페이지</span>
              <select
                value={pageIndex}
                onChange={(e) => {
                  const nextPage = Number(e.target.value);
                  setPageIndex(nextPage);
                }}
                className="px-2 py-1.5 rounded-lg border border-stone-300 bg-white"
              >
                {Array.from({ length: selectedTpl.pages }, (_, i) => (
                  <option key={i} value={i}>
                    Page {i + 1} / {selectedTpl.pages}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-stone-700 font-medium">
              <span>잉크 감도</span>
              <input
                type="range"
                min={-25}
                max={35}
                value={thresholdBias}
                onChange={(e) => setThresholdBias(Number(e.target.value))}
                className="w-24 accent-stone-900"
              />
              <span className="w-7 text-right font-mono">{thresholdBias}</span>
            </label>

            {file && (
              <button
                type="button"
                onClick={() => void runScan(file, manualCorners.length === 4 ? manualCorners : undefined)}
                disabled={scanning}
                className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-800 font-medium flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} /> 재추출
              </button>
            )}
          </div>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 p-7 border-2 border-dashed border-stone-300 hover:border-stone-500 rounded-xl bg-stone-50/70 cursor-pointer transition">
          <Upload className="w-7 h-7 text-stone-500" />
          <span className="text-sm font-semibold text-stone-800">
            {file ? `선택됨: ${file.name}` : 'PNG / JPG 스캔 또는 스마트폰 사진 선택'}
          </span>
          <span className="text-xs text-stone-500">
            OpenCV ArUco 원근 보정 → 그림자 제거 → vtracer 자동 곡선 벡터화
          </span>
          <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
        </label>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMsg}
          </div>
        )}

        {/* Fallback: Manual 4-corner picker when ArUco markers are not automatically detected */}
        {result?.needs_manual_corners && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col gap-3">
            <div className="flex items-start gap-2 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>ArUco 마커 자동 감지에 실패했습니다 (Plan B 수동 보정).</strong> 아래 이미지에서
                네 모서리 마커의 중심을 순서대로 클릭해 주세요:{' '}
                <strong>1) 좌상단 → 2) 우상단 → 3) 우하단 → 4) 좌하단</strong> (현재{' '}
                {manualCorners.length}/4 클릭됨)
              </div>
            </div>
            <div className="relative inline-block mx-auto max-w-lg border border-stone-300 rounded-lg overflow-hidden">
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
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-amber-600 text-white text-xs font-bold flex items-center justify-center shadow"
                >
                  {idx + 1}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Extraction Results */}
        {result && !result.needs_manual_corners && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
            {/* Deskewed Sheet Preview */}
            <div className="lg:col-span-4 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-stone-800">원근 보정 결과</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                  {result.aruco_detected ? 'ArUco 자동 보정' : '수동 보정'} · {result.extracted_count}자 추출
                </span>
              </div>
              <img
                src={result.warped_preview_b64}
                alt="Deskewed sheet"
                className="w-full rounded-xl border border-stone-200 bg-stone-50"
              />
            </div>

            {/* Extracted Cell Grid */}
            <div className="lg:col-span-8 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-800">
                  추출된 셀 검수 ({selectedKeys.size}개 선택됨)
                </span>
                <button
                  type="button"
                  onClick={handleImportSelected}
                  disabled={importing || selectedKeys.size === 0}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  {importing ? '저장 중...' : `선택한 ${selectedKeys.size}개 글자 프로젝트에 가져오기`}
                </button>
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
                      className={`p-2 rounded-xl border text-left transition flex flex-col items-center gap-1 ${
                        !cell.has_ink
                          ? 'opacity-40 border-stone-200 bg-stone-50 cursor-not-allowed'
                          : checked
                          ? 'border-amber-500 bg-amber-50/60 ring-1 ring-amber-500'
                          : 'border-stone-200 bg-white hover:border-stone-400'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between text-[11px]">
                        <span className="font-bold text-stone-900">{cell.label}</span>
                        <span className="text-[10px] text-stone-400">
                          {cell.has_ink ? `${cell.ink_ratio}%` : '빈 칸'}
                        </span>
                      </div>
                      <img
                        src={cell.preview_b64}
                        alt={cell.label}
                        className="w-16 h-16 object-contain rounded border border-stone-200 bg-white"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
