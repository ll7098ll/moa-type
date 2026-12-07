import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Check } from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { CommandPalette } from './components/CommandPalette';
import { NewProjectModal } from './components/NewProjectModal';
import { QrCompanionModal } from './components/QrCompanionModal';
import { StudioProvider, useStudio } from './context/StudioContext';
import { AtelierLayout } from './layouts/AtelierLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { AiBridgePage } from './pages/AiBridgePage';
import { ExportPage } from './pages/ExportPage';
import { GlyphWorkshopPage } from './pages/GlyphWorkshopPage';
import { LandingPage } from './pages/LandingPage';
import { PaperScannerPage } from './pages/PaperScannerPage';
import { PlaygroundPage } from './pages/PlaygroundPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { SentenceWorkspacePage } from './pages/SentenceWorkspacePage';
import { StudioOverviewPage } from './pages/StudioOverviewPage';

const AppRoutes: React.FC = () => {
  const { bootstrapping, toast } = useStudio();

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-paper flex flex-col items-center justify-center gap-3 text-ink-2 text-xs">
        <BrandMark compact />
        <span>MOA Type (모아) 초기화 중...</span>
      </div>
    );
  }

  return (
    <>
      <Routes>
        {/* Zone A: Brand Introduction & Project Hub */}
        <Route element={<PublicLayout />}>
          <Route index element={<LandingPage />} />
          <Route path="projects" element={<ProjectsPage />} />
        </Route>

        {/* Zone B: Focused Multi-Page Studio Workspace */}
        <Route path="studio/:projectId" element={<AtelierLayout />}>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<StudioOverviewPage />} />
          <Route path="sentence" element={<SentenceWorkspacePage />} />
          <Route path="glyphs" element={<GlyphWorkshopPage />} />
          <Route path="playground" element={<PlaygroundPage />} />
          <Route path="scan" element={<PaperScannerPage />} />
          <Route path="export" element={<ExportPage />} />
          <Route path="ai" element={<AiBridgePage />} />
        </Route>

        {/* Catch-all fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Global Overlays */}
      <QrCompanionModal />
      <NewProjectModal />
      <CommandPalette />

      {/* Global Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-obsidian text-paper text-xs font-semibold shadow-xl border border-white/10 flex items-center gap-2 animate-fade-up">
          <Check className="w-4 h-4 text-jade shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
};

export function App() {
  const baseUrl = import.meta.env.BASE_URL.replace(/\/$/, '');
  return (
    <BrowserRouter basename={baseUrl || undefined}>
      <StudioProvider>
        <AppRoutes />
      </StudioProvider>
    </BrowserRouter>
  );
}

export default App;
