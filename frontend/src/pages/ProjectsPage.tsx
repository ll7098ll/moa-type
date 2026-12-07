import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Activity,
  ArrowRight,
  Download,
  Eye,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const ProjectsPage: React.FC = () => {
  const {
    projects,
    setShowNewModal,
    deleteProject,
    importProjectZip,
    flash,
  } = useStudio();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.family_name_ko.toLowerCase().includes(q) ||
        p.family_name_en.toLowerCase().includes(q)
    );
  }, [projects, query]);

  const handleZipImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImporting(true);
    try {
      const restored = await importProjectZip(f);
      navigate(`/studio/${encodeURIComponent(restored.id)}/overview`);
    } catch (err) {
      flash(err instanceof Error ? err.message : '백업 복원에 실패했습니다.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleConfirmDelete = async (id: string) => {
    await deleteProject(id);
    setConfirmDeleteId(null);
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return iso.slice(0, 10);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 py-10 flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-hairline">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-vermilion font-bold">
            Typeface Library
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-1">
            나의 서체 서재
          </h1>
          <p className="text-xs sm:text-sm text-ink-2 mt-1.5">
            제작 중인 손글씨 폰트 프로젝트를 한눈에 관리하고, 백업(`.hfont.zip`)을 복원할 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-3 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="서체 이름 검색..."
              className="pl-8 pr-3 py-2 rounded-xl border border-hairline bg-surface text-xs text-ink outline-none focus:border-ink w-48"
            />
          </div>

          <label className="px-3.5 py-2 rounded-xl border border-hairline bg-surface hover:border-ink/40 text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer transition">
            <Upload className="w-3.5 h-3.5 text-ink-2" />
            <span>{importing ? '복원 중...' : '.hfont.zip 복원'}</span>
            <input
              type="file"
              accept=".zip"
              disabled={importing}
              onChange={handleZipImport}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="px-4 py-2 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 새 서체 만들기
          </button>
        </div>
      </div>

      {/* Typeface Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((proj) => {
          const glyphCount = proj.glyph_count ?? 0;
          const pct = Math.min(100, Math.round((glyphCount / 67) * 100));
          const isDeleting = confirmDeleteId === proj.id;

          return (
            <div
              key={proj.id}
              className="group bg-surface rounded-2xl border border-hairline hover:border-ink/40 transition flex flex-col justify-between overflow-hidden shadow-2xs"
            >
              {/* Specimen Header Block */}
              <Link
                to={`/studio/${encodeURIComponent(proj.id)}/overview`}
                className="p-6 pb-5 paper-grid border-b border-hairline flex flex-col gap-3 hover:bg-paper/40 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-mono text-ink-3 truncate">
                    {proj.family_name_en} · v{proj.version}
                  </span>
                  {proj.style_dna?.calibrated ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-ochre-soft text-ochre">
                      <Activity className="w-3 h-3" /> DNA 계측됨
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface border border-hairline text-ink-3">
                      {proj.style_name || 'Regular'}
                    </span>
                  )}
                </div>

                <div className="py-2">
                  <div className="font-display text-3xl font-bold text-ink tracking-tight truncate group-hover:text-vermilion transition">
                    {proj.family_name_ko}
                  </div>
                  <div className="text-xs text-ink-2 mt-1 truncate">{proj.name}</div>
                </div>
              </Link>

              {/* Progress + Meta + Actions */}
              <div className="p-5 flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-ink-2 font-medium">저장된 글리프</span>
                    <span className="font-mono font-bold text-ink tabular-nums">
                      {glyphCount}개 {glyphCount >= 67 ? '· 빌드 준비됨' : ''}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-surface-muted overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        glyphCount >= 67 ? 'bg-jade' : 'bg-vermilion'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10.5px] text-ink-3 pt-0.5">
                    <span>제작자: {proj.author || 'MOA Type User'}</span>
                    <span className="font-mono">{formatDate(proj.updated_at)}</span>
                  </div>
                </div>

                {isDeleting ? (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs">
                    <span className="text-rose-800 font-semibold">정말 삭제할까요?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-ink-2 font-medium"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmDelete(proj.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/studio/${encodeURIComponent(proj.id)}/overview`}
                      className="flex-1 py-2 px-3 rounded-xl bg-ink hover:bg-obsidian text-paper text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      스튜디오 열기 <ArrowRight className="w-3.5 h-3.5 text-vermilion" />
                    </Link>
                    <Link
                      to={`/studio/${encodeURIComponent(proj.id)}/playground`}
                      title="라이브 시편실 열기"
                      className="p-2 rounded-xl border border-hairline hover:bg-surface-muted text-ink-2 hover:text-ink transition"
                    >
                      <Eye className="w-4 h-4" />
                    </Link>
                    <a
                      href={`/api/projects/${encodeURIComponent(proj.id)}/export-zip`}
                      title=".hfont.zip 백업 다운로드"
                      className="p-2 rounded-xl border border-hairline hover:bg-surface-muted text-ink-2 hover:text-ink transition"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(proj.id)}
                      title="프로젝트 삭제"
                      className="p-2 rounded-xl border border-hairline hover:border-rose-300 hover:bg-rose-50 text-ink-3 hover:text-rose-600 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Create New Card */}
        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="min-h-[270px] rounded-2xl border-2 border-dashed border-hairline hover:border-vermilion/60 bg-paper/50 hover:bg-surface transition p-6 flex flex-col items-center justify-center gap-3 text-center group cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-surface border border-hairline group-hover:bg-vermilion group-hover:text-white group-hover:border-vermilion flex items-center justify-center text-ink-2 transition">
            <Plus className="w-6 h-6" />
          </div>
          <div>
            <div className="text-sm font-bold text-ink">새 손글씨 서체 시작하기</div>
            <p className="text-xs text-ink-3 mt-1 max-w-[220px]">
              5줄 문장, 종이 스캔, 또는 자소 공방으로 새로운 폰트 프로젝트를 만듭니다.
            </p>
          </div>
        </button>
      </div>

      {filtered.length === 0 && projects.length > 0 && (
        <div className="py-12 text-center text-xs text-ink-3 flex flex-col items-center gap-2">
          <FolderOpen className="w-7 h-7 opacity-40" />
          ‘{query}’와 일치하는 서체 프로젝트가 없습니다.
        </div>
      )}
    </div>
  );
};
