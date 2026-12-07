import React, { useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, Cloud, Cpu, Download, Sparkles, Upload } from 'lucide-react';
import { api } from '../api';
import { useStudio } from '../context/StudioContext';

export const AiBridgePage: React.FC = () => {
  const { activeProject, reloadActiveProject, flash } = useStudio();
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ imported_count: number; sample_chars: string[] } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  if (!activeProject) return null;
  const base = `/studio/${encodeURIComponent(activeProject.id)}`;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.importAiZip(activeProject.id, file);
      setResult(res);
      await reloadActiveProject();
      flash(`AI 생성 글리프 ${res.imported_count}개를 프로젝트에 반영했습니다.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 생성 ZIP 임포트 실패');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-5">
      {/* Dark Editorial Banner */}
      <div className="bg-obsidian text-paper rounded-2xl p-6 sm:p-7 border border-obsidian shadow-sm">
        <div className="inline-flex items-center gap-1.5 text-vermilion text-[11px] font-mono font-bold uppercase tracking-wider mb-2">
          <Sparkles className="w-3.5 h-3.5" /> Optional Extension · Google Colab T4 GPU Bridge
        </div>
        <h1 className="font-display text-2xl font-bold mb-2">
          AI Few-Shot Diffusion 브릿지 (FontDiffuser / Korean-Diff-Font)
        </h1>
        <p className="text-xs text-stone-300 leading-relaxed max-w-2xl">
          일반 로컬 PC에서는 기본 8벌식 자소 조합 엔진이 초고속으로 동작합니다. 만약 붓글씨·캘리그라피·연결
          흘림체처럼 AI 스타일 전이가 필요할 때, 아래 2단계 브릿지로{' '}
          <strong className="text-paper">무료 Google Colab T4 GPU</strong>에서 생성한 글리프를 로컬 프로젝트로
          벡터화 임포트해 `.ttf` / `.otf` / `.woff2`로 빌드할 수 있습니다.
        </p>
      </div>

      {/* Symmetrical 2-Step Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-surface rounded-2xl border border-hairline p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-2.5">
            <span className="font-mono text-[11px] font-bold text-vermilion">STEP 01 · EXPORT</span>
            <div className="flex items-center gap-2 text-ink font-bold text-sm">
              <Cloud className="w-4 h-4 text-vermilion" />
              50자 참조 데이터셋 + Colab 노트북 내보내기
            </div>
            <p className="text-xs text-ink-2 leading-relaxed">
              현재 프로젝트 손글씨로 균형 잡힌 한글 50자(128×128 PNG)와 <code>manifest.json</code>,
              바로 실행 가능한 <code>MOA_Type_Colab_AI_Bridge.ipynb</code> 노트북을 ZIP으로 내려받습니다.
            </p>
          </div>
          <a
            href={`/api/projects/${encodeURIComponent(activeProject.id)}/ai-bridge/export`}
            className="w-full py-3 px-4 rounded-xl bg-ink hover:bg-obsidian text-paper text-xs font-bold inline-flex items-center justify-center gap-2 transition"
          >
            <Download className="w-4 h-4 text-vermilion" /> AI Colab 데이터셋팩 ZIP 다운로드
          </a>
        </div>

        <div className="bg-surface rounded-2xl border border-hairline p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-2.5">
            <span className="font-mono text-[11px] font-bold text-jade">STEP 02 · IMPORT</span>
            <div className="flex items-center gap-2 text-ink font-bold text-sm">
              <Cpu className="w-4 h-4 text-jade" />
              AI 생성 글리프 ZIP 임포트 &amp; 자동 벡터화
            </div>
            <p className="text-xs text-ink-2 leading-relaxed">
              Colab에서 생성한 <code>U+XXXX.png</code>(또는 <code>가.png</code>) ZIP을 올리면 로컬{' '}
              <code>vtracer</code> 엔진이 모든 글리프를 벡터로 변환해 개별 덮어쓰기로 저장합니다.
            </p>
          </div>
          <label className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-vermilion/45 bg-vermilion-soft/50 hover:bg-vermilion-soft text-vermilion text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition">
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
        <div className="p-4 rounded-2xl bg-jade-soft border border-jade/30 text-jade text-xs flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 font-bold">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> 총 {result.imported_count}개의 AI 생성 글리프를
              벡터화해 반영했습니다!
            </span>
            <Link to={`${base}/playground`} className="underline">
              라이브 시편실 확인 →
            </Link>
          </div>
          {result.sample_chars.length > 0 && (
            <div className="text-ink-2">반영 샘플: {result.sample_chars.join(' ')}</div>
          )}
        </div>
      )}
    </div>
  );
};
