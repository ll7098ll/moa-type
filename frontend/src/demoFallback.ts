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
  StyleSettings,
} from './types';

const PROJECTS_KEY = 'moa_static_demo_projects_v1';
const GLYPHS_PREFIX = 'moa_static_demo_glyphs_v1_';

let cachedCatalog: CatalogResponse | null = null;
let cachedDemoGlyphs: Record<string, GlyphRecord> | null = null;
let cachedDemoWoff2: ArrayBuffer | null = null;

function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}${relPath.replace(/^\//, '')}`;
}

function defaultStyle(): StyleSettings {
  return {
    stroke_weight: 0,
    slant_deg: 0,
    tracking: 0,
    line_height: 1.35,
    jitter: 0,
    jamo_scale: 1.0,
    use_style_dna: true,
    proportional_hangul: true,
    auto_kerning: true,
    enable_calt: true,
  };
}

function createStarterProject(): ProjectMeta {
  const now = new Date().toISOString();
  return {
    id: 'moa-demo-starter',
    name: '모아 손글씨 스타터 (웹 데모)',
    family_name_en: 'MoaDemoHand',
    family_name_ko: '모아손글씨체',
    style_name: 'Regular',
    author: 'MOA Type Studio',
    version: '2.0',
    license_text: 'SIL Open Font License 1.1 (Personal Craft)',
    style: defaultStyle(),
    style_dna: {
      calibrated: true,
      aspect_ratio: 0.94,
      fill_scale: 0.84,
      detected_slant_deg: 2.1,
      baseline_slope_deg: 0.6,
      avg_stroke_size: 28,
      l_width_ratio: 0.48,
      t_height_ratio: 0.31,
      latin_cap_ratio: 0.72,
      latin_baseline_shift: 0.0,
      sample_count: 52,
    },
    created_at: now,
    updated_at: now,
    glyph_count: 175,
  };
}

function readProjects(): ProjectMeta[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectMeta[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const starter = [createStarterProject()];
  writeProjects(starter);
  return starter;
}

function writeProjects(list: ProjectMeta[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

async function loadDemoGlyphsAsset(): Promise<Record<string, GlyphRecord>> {
  if (cachedDemoGlyphs) return cachedDemoGlyphs;
  const res = await fetch(assetUrl('demo/demo-glyphs.json'));
  if (!res.ok) return {};
  cachedDemoGlyphs = (await res.json()) as Record<string, GlyphRecord>;
  return cachedDemoGlyphs;
}

async function readGlyphs(projectId: string): Promise<Record<string, GlyphRecord>> {
  try {
    const raw = localStorage.getItem(`${GLYPHS_PREFIX}${projectId}`);
    if (raw) {
      return JSON.parse(raw) as Record<string, GlyphRecord>;
    }
  } catch {
    // ignore
  }
  if (projectId === 'moa-demo-starter') {
    const seeded = await loadDemoGlyphsAsset();
    return { ...seeded };
  }
  return {};
}

function writeGlyphs(projectId: string, map: Record<string, GlyphRecord>): void {
  try {
    localStorage.setItem(`${GLYPHS_PREFIX}${projectId}`, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export const demoApi = {
  async getHealth(): Promise<HealthInfo> {
    return {
      status: 'demo',
      version: '2.0.0-static-demo',
      lan_ip: '127.0.0.1',
      lan_url: window.location.href,
      qr_data_url: '',
      default_build_mode: 'flatten',
    };
  },

  async getCatalog(): Promise<CatalogResponse> {
    if (cachedCatalog) return cachedCatalog;
    const res = await fetch(assetUrl('demo/catalog.json'));
    if (!res.ok) {
      throw new Error(`Demo catalog load failed: HTTP ${res.status}`);
    }
    cachedCatalog = (await res.json()) as CatalogResponse;
    return cachedCatalog;
  },

  async listProjects(): Promise<ProjectMeta[]> {
    return readProjects();
  },

  async getProject(projectId: string): Promise<ProjectMeta> {
    const found = readProjects().find((p) => p.id === projectId);
    if (!found) throw new Error('Project not found');
    return found;
  },

  async createProject(payload: {
    name: string;
    family_name_en: string;
    family_name_ko: string;
    author: string;
    seed_demo: boolean;
  }): Promise<ProjectMeta> {
    const now = new Date().toISOString();
    const id = `demo-${Date.now().toString(36)}`;
    let glyphCount = 0;
    if (payload.seed_demo) {
      const seeded = await loadDemoGlyphsAsset();
      writeGlyphs(id, seeded);
      glyphCount = Object.keys(seeded).length;
    }
    const meta: ProjectMeta = {
      id,
      name: payload.name || '새 손글씨 프로젝트',
      family_name_en: payload.family_name_en || 'MoaCustomFont',
      family_name_ko: payload.family_name_ko || '새손글씨체',
      style_name: 'Regular',
      author: payload.author || 'MOA Type User',
      version: '1.0',
      license_text: 'SIL Open Font License 1.1',
      style: defaultStyle(),
      created_at: now,
      updated_at: now,
      glyph_count: glyphCount,
    };
    const list = [meta, ...readProjects()];
    writeProjects(list);
    return meta;
  },

  async updateProject(
    projectId: string,
    payload: Partial<Omit<ProjectMeta, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<ProjectMeta> {
    const list = readProjects();
    const idx = list.findIndex((p) => p.id === projectId);
    if (idx < 0) throw new Error('Project not found');
    const updated: ProjectMeta = {
      ...list[idx],
      ...payload,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    writeProjects(list);
    return updated;
  },

  async deleteProject(projectId: string): Promise<{ deleted: boolean }> {
    const list = readProjects().filter((p) => p.id !== projectId);
    writeProjects(list);
    try {
      localStorage.removeItem(`${GLYPHS_PREFIX}${projectId}`);
    } catch {
      // ignore
    }
    return { deleted: true };
  },

  async listGlyphs(projectId: string): Promise<Record<string, GlyphRecord>> {
    return readGlyphs(projectId);
  },

  async saveGlyph(projectId: string, record: GlyphRecord): Promise<GlyphRecord> {
    const map = await readGlyphs(projectId);
    const saved: GlyphRecord = { ...record, updated_at: new Date().toISOString() };
    map[saved.key] = saved;
    writeGlyphs(projectId, map);
    const list = readProjects().map((p) =>
      p.id === projectId ? { ...p, glyph_count: Object.keys(map).length, updated_at: saved.updated_at! } : p
    );
    writeProjects(list);
    return saved;
  },

  async saveGlyphsBatch(projectId: string, records: GlyphRecord[]): Promise<{ saved: number }> {
    const map = await readGlyphs(projectId);
    const now = new Date().toISOString();
    for (const rec of records) {
      map[rec.key] = { ...rec, updated_at: now };
    }
    writeGlyphs(projectId, map);
    const list = readProjects().map((p) =>
      p.id === projectId ? { ...p, glyph_count: Object.keys(map).length, updated_at: now } : p
    );
    writeProjects(list);
    return { saved: records.length };
  },

  async deleteGlyph(projectId: string, glyphKey: string): Promise<{ deleted: boolean }> {
    const map = await readGlyphs(projectId);
    delete map[glyphKey];
    writeGlyphs(projectId, map);
    const list = readProjects().map((p) =>
      p.id === projectId ? { ...p, glyph_count: Object.keys(map).length } : p
    );
    writeProjects(list);
    return { deleted: true };
  },

  async seedDemo(projectId: string, overwrite = false): Promise<{ added: number; total: number }> {
    const existing = await readGlyphs(projectId);
    const seeded = await loadDemoGlyphsAsset();
    let added = 0;
    for (const [k, v] of Object.entries(seeded)) {
      if (overwrite || !(k in existing)) {
        existing[k] = v;
        added += 1;
      }
    }
    writeGlyphs(projectId, existing);
    const list = readProjects().map((p) =>
      p.id === projectId ? { ...p, glyph_count: Object.keys(existing).length } : p
    );
    writeProjects(list);
    return { added, total: Object.keys(existing).length };
  },

  async fetchPreviewWoff2(): Promise<ArrayBuffer> {
    if (cachedDemoWoff2) return cachedDemoWoff2.slice(0);
    const res = await fetch(assetUrl('demo/moa-demo.woff2'));
    if (!res.ok) {
      throw new Error('웹 데모 폰트 리소스를 불러오지 못했습니다.');
    }
    cachedDemoWoff2 = await res.arrayBuffer();
    return cachedDemoWoff2.slice(0);
  },

  async buildFont(): Promise<BuildResult> {
    throw new Error(
      'GitHub Pages 정적 웹 데모에서는 로컬 Python 폰트 컴파일러(fontTools · skia-pathops)가 실행되지 않습니다. 저장소를 내려받아 start.bat 을 실행하면 11,172자 TTF/OTF/WOFF2 빌드와 100점 품질 검증을 바로 사용할 수 있습니다.'
    );
  },

  async scanTemplate(_params: {
    file: File;
    templateType: PaperTemplateType;
    pageIndex: number;
    thresholdBias: number;
    manualCorners?: number[][];
  }): Promise<ScanResponse> {
    throw new Error(
      '종이 스캔(OpenCV ArUco 원근 보정 · vtracer 벡터화)은 로컬 Python 백엔드에서 동작합니다. 저장소의 start.bat 을 실행해 로컬 환경에서 이용해 주세요.'
    );
  },

  async importProjectZip(): Promise<ProjectMeta> {
    throw new Error(
      '.hfont.zip 백업 복원은 로컬 Python 백엔드(start.bat) 실행 환경에서 지원됩니다.'
    );
  },

  async importAiZip(): Promise<{ imported_count: number; sample_chars: string[] }> {
    throw new Error(
      'Colab AI 글리프 ZIP 일괄 벡터화(vtracer)는 로컬 Python 백엔드(start.bat) 실행 환경에서 지원됩니다.'
    );
  },

  async extractSentence(
    _projectId: string,
    items: SentenceSyllablePayload[]
  ): Promise<SentenceExtractResponse> {
    const written = items.filter((it) => it.strokes && it.strokes.length > 0);
    const hangulCount = written.filter((it) => {
      const cp = it.char.charCodeAt(0);
      return cp >= 0xac00 && cp <= 0xd7a3;
    }).length;
    const latinLower = written.filter((it) => /^[a-z]$/.test(it.char)).length;
    const latinUpper = written.filter((it) => /^[A-Z]$/.test(it.char)).length;
    const digits = written.filter((it) => /^[0-9]$/.test(it.char)).length;
    const punct = Math.max(0, written.length - hangulCount - latinLower - latinUpper - digits);

    return {
      syllables: written.map((it) => ({
        char: it.char,
        roles: it.roles ?? it.strokes.map(() => 'L'),
        status: 'demo_preview',
      })),
      direct_records: {},
      synthesized_records: {},
      missing_base_keys: [],
      style_dna: {
        calibrated: written.length >= 3,
        aspect_ratio: 0.94,
        fill_scale: 0.84,
        detected_slant_deg: 2.1,
        baseline_slope_deg: 0.6,
        avg_stroke_size: 28,
        l_width_ratio: 0.48,
        t_height_ratio: 0.31,
        latin_cap_ratio: 0.72,
        latin_baseline_shift: 0.0,
        sample_count: written.length,
      },
      coverage_summary: {
        total_base_jamo: 67,
        direct_extracted: Math.min(67, hangulCount * 2),
        pro_contextual_extracted: Math.min(120, hangulCount * 3),
        auto_synthesized: Math.max(0, 67 - Math.min(67, hangulCount * 2)),
        covered_total: hangulCount > 0 ? 67 : 0,
        missing_count: hangulCount > 0 ? 0 : 67,
        ready_for_11172: hangulCount > 0,
        latin_lower: latinLower,
        latin_upper: latinUpper,
        digits,
        punct,
        alternates_captured: Math.floor(written.length / 4),
      },
    };
  },

  async applySentence(
    projectId: string,
    items: SentenceSyllablePayload[]
  ): Promise<{
    saved_count: number;
    coverage_summary: SentenceExtractResponse['coverage_summary'];
    missing_base_keys: string[];
    style_dna?: ProjectMeta['style_dna'];
  }> {
    const preview = await this.extractSentence(projectId, items);
    const overrides: GlyphRecord[] = items
      .filter((it) => it.strokes && it.strokes.length > 0)
      .map((it) => ({
        key: `char:${it.char}`,
        label: it.char,
        category: 'hangul_override',
        strokes: it.strokes,
        svg_paths: [],
        source: 'canvas',
      }));
    if (overrides.length > 0) {
      await this.saveGlyphsBatch(projectId, overrides);
    }
    return {
      saved_count: overrides.length,
      coverage_summary: preview.coverage_summary,
      missing_base_keys: [],
      style_dna: preview.style_dna,
    };
  },
};
