import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router';
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Eye,
  FolderKanban,
  Hammer,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { isStaticDemoMode } from '../api';
import { BrandMark } from '../components/BrandMark';
import { useStudio } from '../context/StudioContext';

interface NavDef {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

export const AtelierLayout: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const {
    projects,
    activeProject,
    projectLoading,
    quickDoneCount,
    loadProjectById,
    setShowQr,
    setShowNewModal,
    setShowCmdPalette,
  } = useStudio();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    let alive = true;
    setNotFound(false);
    loadProjectById(projectId).then((meta) => {
      if (alive && !meta) setNotFound(true);
    });
    return () => {
      alive = false;
    };
  }, [projectId, loadProjectById]);

  const base = `/studio/${encodeURIComponent(projectId ?? '')}`;

  const workflowNav: NavDef[] = [
    { to: `${base}/overview`, label: '스튜디오 홈', shortLabel: '홈', icon: LayoutDashboard },
    { to: `${base}/sentence`, label: '문장 작성실', shortLabel: '문장', icon: Wand2, badge: '5줄' },
    { to: `${base}/glyphs`, label: '자소·글자 공방', shortLabel: '공방', icon: PenTool },
    { to: `${base}/playground`, label: '라이브 시편실', shortLabel: '시편', icon: Eye, badge: 'NEW' },
    { to: `${base}/scan`, label: '종이 스캔실', shortLabel: '스캔', icon: Camera },
  ];

  const outputNav: NavDef[] = [
    { to: `${base}/export`, label: '빌드 & 검증실', shortLabel: '빌드', icon: Hammer },
    { to: `${base}/ai`, label: 'AI 확장 브릿지', shortLabel: 'AI', icon: Sparkles },
  ];

  const readyPct = Math.min(100, Math.round((quickDoneCount / 67) * 100));

  const renderNavItem = (item: NavDef, compact = false, onClick?: () => void) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={onClick}
        title={compact ? item.label : undefined}
        className={({ isActive }) =>
          `group flex items-center ${
            compact ? 'justify-center px-2' : 'justify-between px-3'
          } py-2.5 rounded-xl text-xs font-semibold transition ${
            isActive
              ? 'bg-ink text-paper shadow-xs'
              : 'text-ink-2 hover:text-ink hover:bg-surface-muted/80'
          }`
        }
      >
        {({ isActive }) => (
          <>
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-vermilion' : 'text-ink-3 group-hover:text-ink'
                }`}
              />
              {!compact && <span className="truncate">{item.label}</span>}
            </span>
            {!compact && item.badge && (
              <span
                className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded-md font-bold ${
                  isActive
                    ? 'bg-vermilion text-white'
                    : item.badge === 'NEW'
                    ? 'bg-vermilion-soft text-vermilion'
                    : 'bg-surface-muted text-ink-3'
                }`}
              >
                {item.badge}
              </span>
            )}
          </>
        )}
      </NavLink>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      {/* Slim Top Context Bar (52px) */}
      <header className="sticky top-0 z-30 h-[54px] bg-surface/95 backdrop-blur-md border-b border-hairline px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-lg text-ink-2 hover:bg-surface-muted"
            aria-label="메뉴 열기"
          >
            <Menu className="w-4 h-4" />
          </button>

          <Link to="/" className="hover:opacity-90 transition shrink-0">
            <BrandMark compact />
          </Link>

          <ChevronRight className="w-3.5 h-3.5 text-ink-3 hidden sm:block shrink-0" />

          <Link
            to="/projects"
            className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink transition shrink-0"
          >
            서체 서재
          </Link>

          <ChevronRight className="w-3.5 h-3.5 text-ink-3 hidden sm:block shrink-0" />

          {/* Project Switcher */}
          <select
            value={activeProject?.id ?? projectId ?? ''}
            onChange={(e) => {
              const nextId = e.target.value;
              if (nextId) navigate(`/studio/${encodeURIComponent(nextId)}/overview`);
            }}
            aria-label="프로젝트 선택"
            className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-hairline bg-paper text-ink max-w-[175px] sm:max-w-[230px] outline-none focus:border-ink cursor-pointer"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.family_name_ko})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            title="새 서체 만들기"
            className="p-1.5 rounded-lg border border-hairline hover:bg-surface-muted text-ink-2 hover:text-ink transition hidden sm:inline-flex"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {isStaticDemoMode() && (
            <a
              href="https://github.com/ll7098ll/moa-type"
              target="_blank"
              rel="noreferrer"
              title="GitHub Pages 정적 데모 모드 — 실제 폰트 빌드는 로컬 start.bat 실행"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ochre-soft border border-ochre/30 text-ochre text-[10.5px] font-mono font-bold hover:opacity-85 transition"
            >
              WEB DEMO
            </a>
          )}
          {/* Quick 67 Progress Pill */}
          <Link
            to={`${base}/glyphs`}
            title="기본 67자소 완성 현황"
            className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-full bg-paper border border-hairline hover:border-ink/40 transition text-[11px]"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                quickDoneCount >= 67 ? 'bg-jade' : 'bg-vermilion'
              }`}
            />
            <span className="text-ink-2 font-medium">기본 자소</span>
            <span className="font-mono font-bold text-ink tabular-nums">
              {quickDoneCount}/67
            </span>
          </Link>

          {/* Cmd+K Quick Jump */}
          <button
            type="button"
            onClick={() => setShowCmdPalette(true)}
            className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-hairline bg-paper hover:border-ink/40 text-xs text-ink-3 hover:text-ink transition"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">빠른 이동</span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-hairline text-ink-2">
              ⌘K
            </kbd>
          </button>

          {/* Tablet QR Companion */}
          <button
            type="button"
            onClick={() => setShowQr(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ink hover:bg-obsidian text-paper text-xs font-semibold transition"
          >
            <QrCode className="w-3.5 h-3.5 text-vermilion" />
            <span className="hidden sm:inline">태블릿 QR</span>
          </button>
        </div>
      </header>

      {/* Workspace Body: Left Rail + Main Viewport */}
      <div className="flex-1 flex min-h-0">
        {/* Desktop Collapsible Studio Rail */}
        <aside
          className={`hidden lg:flex flex-col justify-between shrink-0 bg-surface/75 border-r border-hairline transition-all duration-200 ${
            collapsed ? 'w-[68px]' : 'w-[224px]'
          }`}
        >
          <div className="p-3 flex flex-col gap-5 overflow-y-auto">
            {/* Group 1: Creation Flow */}
            <div className="flex flex-col gap-1">
              {!collapsed && (
                <div className="px-3 mb-1 text-[10px] font-mono uppercase tracking-wider text-ink-3 font-semibold">
                  Atelier Workflow
                </div>
              )}
              {workflowNav.map((it) => renderNavItem(it, collapsed))}
            </div>

            {/* Group 2: Build & Extensions */}
            <div className="flex flex-col gap-1 pt-3 border-t border-hairline">
              {!collapsed && (
                <div className="px-3 mb-1 text-[10px] font-mono uppercase tracking-wider text-ink-3 font-semibold">
                  Publish & Lab
                </div>
              )}
              {outputNav.map((it) => renderNavItem(it, collapsed))}
            </div>

            {/* Compact Progress Card when expanded */}
            {!collapsed && (
              <div className="mt-1 p-3 rounded-xl bg-paper border border-hairline">
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="font-semibold text-ink-2">11,172자 준비율</span>
                  <span className="font-mono font-bold text-ink tabular-nums">{readyPct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-muted overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      readyPct >= 100 ? 'bg-jade' : 'bg-vermilion'
                    }`}
                    style={{ width: `${readyPct}%` }}
                  />
                </div>
                <p className="text-[10.5px] text-ink-3 mt-1.5 leading-snug">
                  {readyPct >= 100
                    ? '완성형 폰트 즉시 빌드 가능'
                    : `기본 자소 ${67 - quickDoneCount}개 남음`}
                </p>
              </div>
            )}
          </div>

          {/* Rail Bottom Controls */}
          <div className="p-3 border-t border-hairline flex flex-col gap-1">
            {!collapsed && (
              <>
                <Link
                  to="/projects"
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink-2 hover:text-ink hover:bg-surface-muted transition"
                >
                  <FolderKanban className="w-3.5 h-3.5 text-ink-3" /> 서체 서재
                </Link>
                <Link
                  to="/"
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink-2 hover:text-ink hover:bg-surface-muted transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-ink-3" /> 소개 페이지
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className={`flex items-center ${
                collapsed ? 'justify-center' : 'justify-between px-3'
              } py-2 rounded-xl text-[11px] font-medium text-ink-3 hover:text-ink hover:bg-surface-muted transition`}
              title={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
            >
              {!collapsed && <span>레일 접기</span>}
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>
        </aside>

        {/* Mobile / Tablet Slide Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden bg-obsidian/50 backdrop-blur-[2px] flex"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-[268px] bg-surface h-full border-r border-hairline p-4 flex flex-col justify-between shadow-2xl"
            >
              <div className="flex flex-col gap-4 overflow-y-auto">
                <div className="flex items-center justify-between pb-3 border-b border-hairline">
                  <BrandMark subtitle="Studio" />
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 rounded-lg text-ink-3 hover:bg-surface-muted"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="px-3 text-[10px] font-mono uppercase text-ink-3">Workflow</span>
                  {workflowNav.map((it) =>
                    renderNavItem(it, false, () => setMobileMenuOpen(false))
                  )}
                </div>
                <div className="flex flex-col gap-1 pt-3 border-t border-hairline">
                  <span className="px-3 text-[10px] font-mono uppercase text-ink-3">Publish</span>
                  {outputNav.map((it) =>
                    renderNavItem(it, false, () => setMobileMenuOpen(false))
                  )}
                </div>
              </div>
              <div className="pt-3 border-t border-hairline flex flex-col gap-1">
                <Link
                  to="/projects"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-ink-2 hover:bg-surface-muted"
                >
                  <FolderKanban className="w-4 h-4" /> 서체 서재
                </Link>
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-ink-2 hover:bg-surface-muted"
                >
                  <ArrowLeft className="w-4 h-4" /> 소개 페이지
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Active Studio Page Content */}
        <main className="flex-1 min-w-0 overflow-y-auto p-3.5 sm:p-5 lg:p-6 pb-24 lg:pb-8">
          {notFound ? (
            <div className="max-w-md mx-auto mt-16 bg-surface rounded-2xl border border-hairline p-8 text-center flex flex-col items-center gap-3">
              <h2 className="font-display text-lg font-bold text-ink">프로젝트를 찾을 수 없습니다</h2>
              <p className="text-xs text-ink-2">
                삭제되었거나 잘못된 프로젝트 주소입니다. 서체 서재에서 프로젝트를 선택해 주세요.
              </p>
              <Link
                to="/projects"
                className="mt-2 px-4 py-2 rounded-xl bg-ink text-paper text-xs font-bold"
              >
                서체 서재로 이동
              </Link>
            </div>
          ) : projectLoading && !activeProject ? (
            <div className="min-h-[60vh] flex flex-col items-center justify-center gap-2 text-xs text-ink-3">
              <div className="w-6 h-6 rounded-full border-2 border-hairline border-t-vermilion animate-spin" />
              <span>작업실을 여는 중...</span>
            </div>
          ) : (
            <div className="max-w-[1380px] mx-auto animate-fade-up">
              <Outlet />
            </div>
          )}
        </main>
      </div>

      {/* Tablet Portrait & Mobile Bottom Navigation Dock (6 ergonomic touch tabs + safe-area) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-hairline px-2 sm:px-6 pt-1.5 pb-safe shadow-[0_-4px_20px_-10px_rgba(17,19,24,0.12)]">
        <div className="max-w-2xl mx-auto grid grid-cols-6 gap-1">
          {[workflowNav[0], workflowNav[1], workflowNav[2], workflowNav[3], workflowNav[4], outputNav[0]].map(
            ({ to, shortLabel, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-bold transition ${
                    isActive
                      ? 'bg-vermilion-soft text-vermilion'
                      : 'text-ink-3 hover:text-ink hover:bg-surface-muted/60'
                  }`
                }
              >
                <Icon className="w-[18px] h-[18px]" />
                <span>{shortLabel}</span>
              </NavLink>
            )
          )}
        </div>
      </nav>
    </div>
  );
};
