import type {
  BuildResult,
  CatalogResponse,
  GlyphRecord,
  HealthInfo,
  PaperTemplateType,
  ProjectMeta,
  ScanResponse,
  SentenceExtractResponse,
  SentenceSyllablePayload,
  StyleDNA,
  StyleSettings,
} from './types';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth(port?: number): Promise<HealthInfo> {
    const q = port ? `?port=${port}` : '';
    return jsonFetch<HealthInfo>(`/api/health${q}`);
  },

  getCatalog(): Promise<CatalogResponse> {
    return jsonFetch<CatalogResponse>('/api/catalog');
  },

  listProjects(): Promise<ProjectMeta[]> {
    return jsonFetch<ProjectMeta[]>('/api/projects');
  },

  getProject(projectId: string): Promise<ProjectMeta> {
    return jsonFetch<ProjectMeta>(`/api/projects/${encodeURIComponent(projectId)}`);
  },

  createProject(payload: {
    name: string;
    family_name_en: string;
    family_name_ko: string;
    author: string;
    seed_demo: boolean;
  }): Promise<ProjectMeta> {
    return jsonFetch<ProjectMeta>('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  updateProject(
    projectId: string,
    payload: Partial<Omit<ProjectMeta, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<ProjectMeta> {
    return jsonFetch<ProjectMeta>(`/api/projects/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  deleteProject(projectId: string): Promise<{ deleted: boolean }> {
    return jsonFetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    });
  },

  listGlyphs(projectId: string): Promise<Record<string, GlyphRecord>> {
    return jsonFetch<Record<string, GlyphRecord>>(
      `/api/projects/${encodeURIComponent(projectId)}/glyphs`
    );
  },

  saveGlyph(projectId: string, record: GlyphRecord): Promise<GlyphRecord> {
    return jsonFetch<GlyphRecord>(
      `/api/projects/${encodeURIComponent(projectId)}/glyphs`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      }
    );
  },

  saveGlyphsBatch(projectId: string, records: GlyphRecord[]): Promise<{ saved: number }> {
    return jsonFetch<{ saved: number }>(
      `/api/projects/${encodeURIComponent(projectId)}/glyphs/batch`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(records),
      }
    );
  },

  deleteGlyph(projectId: string, glyphKey: string): Promise<{ deleted: boolean }> {
    return jsonFetch(
      `/api/projects/${encodeURIComponent(projectId)}/glyphs/${encodeURIComponent(glyphKey)}`,
      { method: 'DELETE' }
    );
  },

  seedDemo(projectId: string, overwrite = false): Promise<{ added: number; total: number }> {
    return jsonFetch(
      `/api/projects/${encodeURIComponent(projectId)}/seed-demo?overwrite=${overwrite}`,
      { method: 'POST' }
    );
  },

  async fetchPreviewWoff2(
    projectId: string,
    text: string,
    style: StyleSettings
  ): Promise<ArrayBuffer> {
    const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, style }),
    });
    if (!res.ok) {
      throw new Error(`Preview failed: HTTP ${res.status}`);
    }
    return res.arrayBuffer();
  },

  buildFont(
    projectId: string,
    payload: {
      charset: 'ascii' | 'ksx1001' | 'ksx2780' | 'full_11172';
      formats: ('ttf' | 'otf' | 'woff2')[];
      build_mode: 'flatten' | 'composite';
      include_specimen: boolean;
      style: StyleSettings;
    }
  ): Promise<BuildResult> {
    return jsonFetch<BuildResult>(
      `/api/projects/${encodeURIComponent(projectId)}/build`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
  },

  async scanTemplate(params: {
    file: File;
    templateType: PaperTemplateType;
    pageIndex: number;
    thresholdBias: number;
    manualCorners?: number[][];
  }): Promise<ScanResponse> {
    const form = new FormData();
    form.append('file', params.file);
    form.append('template_type', params.templateType);
    form.append('page_index', String(params.pageIndex));
    form.append('threshold_bias', String(params.thresholdBias));
    if (params.manualCorners) {
      form.append('manual_corners_json', JSON.stringify(params.manualCorners));
    }
    return jsonFetch<ScanResponse>('/api/scanner/scan', {
      method: 'POST',
      body: form,
    });
  },

  async importProjectZip(file: File, newName?: string): Promise<ProjectMeta> {
    const form = new FormData();
    form.append('file', file);
    if (newName) form.append('new_name', newName);
    return jsonFetch<ProjectMeta>('/api/projects/import-zip', {
      method: 'POST',
      body: form,
    });
  },

  async importAiZip(
    projectId: string,
    file: File
  ): Promise<{ imported_count: number; sample_chars: string[] }> {
    const form = new FormData();
    form.append('file', file);
    return jsonFetch(`/api/projects/${encodeURIComponent(projectId)}/ai-bridge/import`, {
      method: 'POST',
      body: form,
    });
  },

  extractSentence(
    projectId: string,
    items: SentenceSyllablePayload[]
  ): Promise<SentenceExtractResponse> {
    return jsonFetch<SentenceExtractResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/extract-sentence`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      }
    );
  },

  applySentence(
    projectId: string,
    items: SentenceSyllablePayload[],
    saveSyllableOverrides = true,
    applyStyleDna = true
  ): Promise<{
    saved_count: number;
    coverage_summary: SentenceExtractResponse['coverage_summary'];
    missing_base_keys: string[];
    style_dna?: StyleDNA;
  }> {
    return jsonFetch(
      `/api/projects/${encodeURIComponent(projectId)}/apply-sentence`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          save_syllable_overrides: saveSyllableOverrides,
          apply_style_dna: applyStyleDna,
        }),
      }
    );
  },
};
