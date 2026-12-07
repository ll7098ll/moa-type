import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { Camera, PenTool, Sparkles, Wand2, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

type StartMode = 'sentence' | 'scan' | 'glyphs';

export const NewProjectModal: React.FC = () => {
  const { showNewModal, setShowNewModal, createProject } = useStudio();
  const navigate = useNavigate();

  const [name, setName] = useState('나의 첫 손글씨체');
  const [ko, setKo] = useState('내손글씨체');
  const [en, setEn] = useState('MoaHandFont');
  const [author, setAuthor] = useState('MOA Type User');
  const [seedDemo, setSeedDemo] = useState(true);
  const [startMode, setStartMode] = useState<StartMode>('sentence');
  const [submitting, setSubmitting] = useState(false);

  if (!showNewModal) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await createProject({
        name: name.trim() || '새 손글씨 프로젝트',
        family_name_ko: ko.trim() || '내손글씨체',
        family_name_en: en.trim() || 'MoaHandFont',
        author: author.trim() || 'MOA Type User',
        seed_demo: seedDemo,
      });
      setShowNewModal(false);
      navigate(`/studio/${encodeURIComponent(created.id)}/${startMode}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-obsidian/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setShowNewModal(false)}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface rounded-2xl border border-hairline shadow-2xl max-w-lg w-full p-6 flex flex-col gap-4 animate-fade-up"
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-vermilion font-semibold">
              New Typeface
            </span>
            <h2 className="font-display text-xl font-bold text-ink mt-0.5">
              새 손글씨 서체 만들기
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowNewModal(false)}
            className="p-1.5 rounded-lg text-ink-3 hover:text-ink hover:bg-surface-muted transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-ink-2">프로젝트 이름</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 2026 겨울 일기체"
              className="px-3.5 py-2.5 rounded-xl border border-hairline bg-paper/60 text-ink outline-none focus:border-ink transition"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-ink-2">한글 폰트명</span>
              <input
                required
                value={ko}
                onChange={(e) => setKo(e.target.value)}
                placeholder="내손글씨체"
                className="px-3.5 py-2.5 rounded-xl border border-hairline bg-paper/60 text-ink outline-none focus:border-ink transition"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-ink-2">영문 패밀리명</span>
              <input
                required
                value={en}
                onChange={(e) => setEn(e.target.value)}
                placeholder="MoaHandFont"
                className="px-3.5 py-2.5 rounded-xl border border-hairline bg-paper/60 text-ink font-mono outline-none focus:border-ink transition"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-ink-2">제작자 (메타데이터)</span>
            <input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-hairline bg-paper/60 text-ink outline-none focus:border-ink transition"
            />
          </label>
        </div>

        {/* Starting Workflow Choice */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-ink-2">어떤 방식으로 시작할까요?</span>
          <div className="grid grid-cols-3 gap-2">
            {[
              {
                id: 'sentence' as const,
                icon: Wand2,
                title: '5줄 문장 쓰기',
                desc: '가장 빠름 · DNA 추출',
              },
              {
                id: 'scan' as const,
                icon: Camera,
                title: '종이 스캔',
                desc: 'A4 인쇄 · 펜 작성',
              },
              {
                id: 'glyphs' as const,
                icon: PenTool,
                title: '자소 공방',
                desc: '한 자씩 정밀 필기',
              },
            ].map(({ id, icon: Icon, title, desc }) => (
              <button
                key={id}
                type="button"
                onClick={() => setStartMode(id)}
                className={`p-3 rounded-xl border text-left transition flex flex-col gap-1.5 ${
                  startMode === id
                    ? 'border-ink bg-ink text-paper'
                    : 'border-hairline bg-paper/50 text-ink hover:border-ink/40'
                }`}
              >
                <Icon className={`w-4 h-4 ${startMode === id ? 'text-vermilion' : 'text-ink-2'}`} />
                <div className="text-xs font-bold leading-tight">{title}</div>
                <div
                  className={`text-[10px] leading-tight ${
                    startMode === id ? 'text-stone-300' : 'text-ink-3'
                  }`}
                >
                  {desc}
                </div>
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-ochre-soft/60 border border-ochre/20 text-xs text-ink-2 cursor-pointer">
          <input
            type="checkbox"
            checked={seedDemo}
            onChange={(e) => setSeedDemo(e.target.checked)}
            className="accent-ink mt-0.5"
          />
          <span>
            <strong className="text-ink">기본 자소 67개 데모 획으로 미리 채워 시작</strong> — 생성
            즉시 시편실에서 테스트하고, 내가 쓴 글자만 덮어씌울 수 있습니다.
          </span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowNewModal(false)}
            className="px-4 py-2.5 rounded-xl border border-hairline hover:bg-surface-muted text-xs font-semibold text-ink-2 transition"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-vermilion hover:bg-vermilion-dark text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {submitting ? '생성 중...' : '스튜디오 열기'}
          </button>
        </div>
      </form>
    </div>
  );
};
