import React from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { ArrowRight, ExternalLink, FolderKanban, Plus } from 'lucide-react';
import { isStaticDemoMode } from '../api';
import { BrandMark } from '../components/BrandMark';
import { useStudio } from '../context/StudioContext';

export const PublicLayout: React.FC = () => {
  const { projects, ensureDefaultProject, setShowNewModal } = useStudio();
  const navigate = useNavigate();

  const handleQuickStart = async () => {
    const proj = await ensureDefaultProject();
    navigate(`/studio/${encodeURIComponent(proj.id)}/overview`);
  };

  const demoMode = isStaticDemoMode();
  const baseHref = import.meta.env.BASE_URL || '/';

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      {demoMode && (
        <div className="bg-obsidian text-paper/90 text-[11px] px-4 py-2 border-b border-white/10">
          <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-vermilion font-mono mr-1.5">WEB DEMO</strong>
              GitHub Pages 정적 체험 모드입니다. 필기·시편·프로젝트 UI를 바로 체험할 수 있으며, 실제 11,172자 TTF/OTF 빌드 및 종이 스캔은 로컬 실행(<code>start.bat</code>)에서 지원됩니다.
            </span>
            <a
              href="https://github.com/ll7098ll/moa-type"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-paper font-semibold underline underline-offset-2 hover:text-vermilion transition shrink-0"
            >
              GitHub에서 로컬 실행 보기 <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}
      {/* Editorial Top Header */}
      <header className="sticky top-0 z-30 bg-paper/90 backdrop-blur-md border-b border-hairline">
        <div className="max-w-[1280px] mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="hover:opacity-90 transition">
            <BrandMark subtitle="Local-First Korean Type Foundry" />
          </Link>

          <nav className="hidden md:flex items-center gap-1 text-xs font-semibold">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `px-3.5 py-2 rounded-lg transition ${
                  isActive ? 'bg-surface text-ink border border-hairline shadow-2xs' : 'text-ink-2 hover:text-ink'
                }`
              }
            >
              소개
            </NavLink>
            <a
              href={`${baseHref}#workflow`}
              className="px-3.5 py-2 rounded-lg text-ink-2 hover:text-ink transition"
            >
              제작 방식
            </a>
            <a
              href={`${baseHref}#features`}
              className="px-3.5 py-2 rounded-lg text-ink-2 hover:text-ink transition"
            >
              핵심 기술
            </a>
            <NavLink
              to="/projects"
              className={({ isActive }) =>
                `px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition ${
                  isActive ? 'bg-surface text-ink border border-hairline shadow-2xs' : 'text-ink-2 hover:text-ink'
                }`
              }
            >
              <FolderKanban className="w-3.5 h-3.5" />
              서체 서재
              {projects.length > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-surface-muted text-ink-2">
                  {projects.length}
                </span>
              )}
            </NavLink>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-hairline bg-surface hover:border-ink/40 text-xs font-semibold text-ink transition"
            >
              <Plus className="w-3.5 h-3.5" /> 새 서체
            </button>
            <button
              type="button"
              onClick={() => void handleQuickStart()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ink hover:bg-obsidian text-paper text-xs font-bold transition shadow-xs"
            >
              스튜디오 열기 <ArrowRight className="w-3.5 h-3.5 text-vermilion" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-hairline bg-surface/60 mt-16">
        <div className="max-w-[1280px] mx-auto px-5 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-ink-3">
          <div className="flex items-center gap-3">
            <BrandMark compact />
            <div>
              <p className="font-semibold text-ink-2">MOA Type (모아) — Local-First Korean Type Foundry</p>
              <p className="text-[11px] mt-0.5">
                몇 줄의 획을 모아, 외장 GPU 없이 100% 로컬에서 짓는 11,172자 한글 손글씨 활자 공방
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-mono">
            <Link to="/" className="hover:text-ink transition">
              Overview
            </Link>
            <Link to="/projects" className="hover:text-ink transition">
              Projects
            </Link>
            <span>TTF · OTF · WOFF2</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
