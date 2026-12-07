import React, { useState } from 'react';
import { CheckCircle2, Cloud, Cpu, Download, Sparkles, Upload } from 'lucide-react';
import { api } from '../api';

interface AiBridgePanelProps {
  projectId: string;
  onImported: () => Promise<void>;
}

export const AiBridgePanel: React.FC<AiBridgePanelProps> = ({ projectId, onImported }) => {
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ imported_count: number; sample_chars: string[] } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.importAiZip(projectId, file);
      setResult(res);
      await onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 생성 ZIP 임포트 실패');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-5">
      <div className="bg-gradient-to-br from-stone-900 to-stone-800 text-amber-50 rounded-2xl p-6 shadow-md">
        <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider mb-2">
          <Sparkles className="w-4 h-4" /> Phase 2 Optional Plugin · Google Colab T4 GPU Bridge
        </div>
        <h2 className="text-xl font-bold mb-2">
          AI Few-Shot Diffusion 브릿지 (FontDiffuser / Korean-Diff-Font)
        </h2>
        <p className="text-xs text-stone-300 leading-relaxed">
          로컬 PC(8GB RAM / 내장 그래픽)에서는 기본 8벌식 조합 엔진이 초고속으로 동작합니다.
          만약 붓글씨·캘리그라피·연결 흘림체처럼 AI 스타일 전이가 필요할 경우, 아래 2단계 브릿지를
          통해 <strong>무료 Google Colab T4 GPU</strong>에서 생성한 글리프를 로컬 프로젝트로
          임포트하여 `.ttf` / `.otf` / `.woff2`로 컴파일할 수 있습니다.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Step 1: Export Reference Pack */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-stone-900 font-bold text-sm">
              <Cloud className="w-5 h-5 text-amber-600" />
              1단계. 50자 참조 데이터셋 + Colab 노트북 내보내기
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              현재 프로젝트의 손글씨로 균형 잡힌 한글 50자(128×128 PNG)와{' '}
              <code>manifest.json</code>, 그리고 바로 실행할 수 있는{' '}
              <code>HandFont_Colab_AI_Bridge.ipynb</code> 노트북을 한 번에 ZIP으로 묶어 내려받습니다.
            </p>
          </div>
          <a
            href={`/api/projects/${encodeURIComponent(projectId)}/ai-bridge/export`}
            className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4 text-amber-400" /> AI Colab 데이터셋팩 ZIP 다운로드
          </a>
        </div>

        {/* Step 2: Import AI Generated PNGs */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-stone-900 font-bold text-sm">
              <Cpu className="w-5 h-5 text-amber-600" />
              2단계. AI 생성 글리프 ZIP 임포트 & 자동 벡터화
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              Colab에서 생성한 <code>U+XXXX.png</code>(또는 <code>가.png</code>) 파일이 담긴 ZIP을
              업로드하면 로컬 <code>vtracer</code> 엔진이 모든 글리프를 벡터로 변환해 프로젝트 개별
              오버라이드로 자동 저장합니다.
            </p>
          </div>

          <label className="w-full py-2.5 px-4 rounded-xl border-2 border-dashed border-amber-400 bg-amber-50/70 hover:bg-amber-100/70 text-amber-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" />
            {importing ? 'vtracer 배치 벡터화 중...' : 'AI 생성 글리프 ZIP 업로드'}
            <input
              type="file"
              accept=".zip"
              disabled={importing}
              onChange={handleUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {error}
        </div>
      )}

      {result && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex flex-col gap-2">
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="w-4 h-4" /> 총 {result.imported_count}개의 AI 생성 글리프를
            벡터화하여 프로젝트에 반영했습니다!
          </div>
          {result.sample_chars.length > 0 && (
            <div className="text-emerald-800">
              반영된 샘플: {result.sample_chars.join(' ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
