import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  BookOpen,
  Camera,
  CornerDownLeft,
  Eye,
  FolderKanban,
  Hammer,
  Home,
  LayoutDashboard,
  PenTool,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    showCmdPalette,
    setShowCmdPalette,
    activeProject,
    projects,
    setShowQr,
    setShowNewModal,
  } = useStudio();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (showCmdPalette) {
      setQuery('');
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [showCmdPalette]);

  const pid = activeProject?.id ?? projects[0]?.id;

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];
    const trimmed = query.trim();

    // If user typed a single character, allow direct jump to glyph editor override!
    if (pid && Array.from(trimmed).length === 1) {
      const ch = Array.from(trimmed)[0];
      list.push({
        id: `char-${ch}`,
        group: '글자 바로 편집',
        label: `‘${ch}’ 직접 손글씨 덮어쓰기 열기`,
        hint: '자소·글자 공방',
        icon: PenTool,
        action: () => navigate(`/studio/${encodeURIComponent(pid)}/glyphs?char=${encodeURIComponent(ch)}`),
      });
    }

    if (pid) {
      const base = `/studio/${encodeURIComponent(pid)}`;
      list.push(
        { id: 'st-home', group: '작업 스튜디오', label: '스튜디오 홈 (진행 대시보드)', hint: 'Overview', icon: LayoutDashboard, action: () => navigate(`${base}/overview`) },
        { id: 'st-sentence', group: '작업 스튜디오', label: '문장 작성실 (골든 5줄 DNA)', hint: 'Sentence', icon: Wand2, action: () => navigate(`${base}/sentence`) },
        { id: 'st-glyphs', group: '작업 스튜디오', label: '자소·글자 공방 (67/344/개별)', hint: 'Glyphs', icon: PenTool, action: () => navigate(`${base}/glyphs`) },
        { id: 'st-playground', group: '작업 스튜디오', label: '라이브 시편실 & 스타일 튜너', hint: 'Playground', icon: Eye, action: () => navigate(`${base}/playground`) },
        { id: 'st-scan', group: '작업 스튜디오', label: '종이 템플릿 스캔실 (ArUco)', hint: 'Scanner', icon: Camera, action: () => navigate(`${base}/scan`) },
        { id: 'st-export', group: '작업 스튜디오', label: '빌드 & 품질 검증실 (TTF/OTF/WOFF2)', hint: 'Export', icon: Hammer, action: () => navigate(`${base}/export`) },
        { id: 'st-ai', group: '작업 스튜디오', label: 'AI 확장 브릿지 (Google Colab)', hint: 'AI Bridge', icon: Sparkles, action: () => navigate(`${base}/ai`) }
      );
    }

    list.push(
      { id: 'nav-projects', group: '탐색 & 도구', label: '서체 서재 (모든 프로젝트 보기)', hint: '/projects', icon: FolderKanban, action: () => navigate('/projects') },
      { id: 'nav-landing', group: '탐색 & 도구', label: '소개 페이지로 이동', hint: '/', icon: Home, action: () => navigate('/') },
      { id: 'act-new', group: '탐색 & 도구', label: '새 손글씨 서체 프로젝트 만들기', hint: 'Create', icon: Plus, action: () => setShowNewModal(true) },
      { id: 'act-qr', group: '탐색 & 도구', label: '태블릿 / 모바일 QR 필기 연동 열기', hint: 'LAN QR', icon: QrCode, action: () => setShowQr(true) }
    );

    if (!trimmed) return list;
    const q = trimmed.toLowerCase();
    return list.filter(
      (it) =>
        it.id.startsWith('char-') ||
        it.label.toLowerCase().includes(q) ||
        (it.hint?.toLowerCase().includes(q) ?? false) ||
        it.group.toLowerCase().includes(q)
    );
  }, [pid, query, navigate, setShowNewModal, setShowQr]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!showCmdPalette) return null;

  const runItem = (item: CommandItem) => {
    setShowCmdPalette(false);
    item.action();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setShowCmdPalette(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIdx]) {
      e.preventDefault();
      runItem(items[selectedIdx]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-obsidian/55 backdrop-blur-[2px] flex items-start justify-center pt-[14vh] p-4"
      onClick={() => setShowCmdPalette(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="bg-surface rounded-2xl border border-hairline shadow-2xl w-full max-w-lg overflow-hidden animate-fade-up"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-hairline">
          <Search className="w-4 h-4 text-ink-3 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="페이지 이동, 도구 실행, 또는 편집할 한글 1자 입력 (예: 꿈)..."
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-3 outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-muted text-ink-3 border border-hairline">
            ESC
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2 flex flex-col gap-0.5">
          {items.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === selectedIdx;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => runItem(item)}
                className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-left transition ${
                  active ? 'bg-ink text-paper' : 'text-ink hover:bg-surface-muted/70'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-vermilion' : 'text-ink-2'}`} />
                  <span className="text-xs font-semibold truncate">{item.label}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0 ml-2">
                  {item.hint && (
                    <span
                      className={`text-[10px] font-mono ${
                        active ? 'text-stone-300' : 'text-ink-3'
                      }`}
                    >
                      {item.hint}
                    </span>
                  )}
                  {active && <CornerDownLeft className="w-3.5 h-3.5 text-stone-400" />}
                </span>
              </button>
            );
          })}
          {items.length === 0 && (
            <div className="py-10 text-center text-xs text-ink-3 flex flex-col items-center gap-1.5">
              <BookOpen className="w-5 h-5 opacity-40" />
              일치하는 메뉴가 없습니다.
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-hairline bg-paper/70 flex items-center justify-between text-[10.5px] text-ink-3">
          <span>↑↓ 이동 · Enter 실행</span>
          <span className="font-mono">MOA Type · 모아 ⌘K</span>
        </div>
      </div>
    </div>
  );
};
