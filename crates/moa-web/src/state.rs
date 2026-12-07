use js_sys::{Array, Uint8Array};
use leptos::prelude::*;
use moa_engine::{
    generate_demo_glyphs, quick_jamo_catalog, GlyphRecord, ProjectBundle, ProjectMeta,
    StyleSettings,
};
use std::collections::BTreeMap;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::spawn_local;
use web_sys::{Blob, BlobPropertyBag, FontFace, HtmlAnchorElement, Url};

const PROJECTS_KEY: &str = "moa_rust_projects_v1";
const GLYPHS_PREFIX: &str = "moa_rust_glyphs_v1_";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StudioTab {
    Overview,
    Sentence,
    Glyphs,
    Playground,
    Scan,
    Export,
}

impl StudioTab {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Overview => "overview",
            Self::Sentence => "sentence",
            Self::Glyphs => "glyphs",
            Self::Playground => "playground",
            Self::Scan => "scan",
            Self::Export => "export",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "sentence" => Self::Sentence,
            "glyphs" => Self::Glyphs,
            "playground" => Self::Playground,
            "scan" => Self::Scan,
            "export" => Self::Export,
            _ => Self::Overview,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Route {
    Landing,
    Projects,
    Studio {
        project_id: String,
        tab: StudioTab,
        override_char: Option<String>,
    },
}

impl Route {
    pub fn to_hash(&self) -> String {
        match self {
            Self::Landing => "#/".to_string(),
            Self::Projects => "#/projects".to_string(),
            Self::Studio {
                project_id,
                tab,
                override_char,
            } => {
                if let Some(ch) = override_char {
                    format!("#/studio/{}/{}?char={}", project_id, tab.as_str(), ch)
                } else {
                    format!("#/studio/{}/{}", project_id, tab.as_str())
                }
            }
        }
    }

    pub fn parse_hash(raw: &str) -> Self {
        let trimmed = raw.trim_start_matches('#').trim_start_matches('/');
        if trimmed.is_empty() {
            return Self::Landing;
        }
        let (path_part, query_part) = trimmed.split_once('?').unwrap_or((trimmed, ""));
        let segs: Vec<&str> = path_part.split('/').filter(|s| !s.is_empty()).collect();
        match segs.as_slice() {
            ["projects"] => Self::Projects,
            ["studio", pid] => Self::Studio {
                project_id: (*pid).to_string(),
                tab: StudioTab::Overview,
                override_char: None,
            },
            ["studio", pid, tab] => {
                let mut ov = None;
                for pair in query_part.split('&') {
                    if let Some((k, v)) = pair.split_once('=') {
                        if k == "char" && !v.is_empty() {
                            ov = Some(
                                js_sys::decode_uri_component(v)
                                    .ok()
                                    .and_then(|s| s.as_string())
                                    .unwrap_or_else(|| v.to_string()),
                            );
                        }
                    }
                }
                Self::Studio {
                    project_id: (*pid).to_string(),
                    tab: StudioTab::from_str(tab),
                    override_char: ov,
                }
            }
            _ => Self::Landing,
        }
    }
}

pub fn now_iso() -> String {
    js_sys::Date::new_0()
        .to_iso_string()
        .as_string()
        .unwrap_or_else(|| "2026-12-07T00:00:00.000Z".to_string())
}

pub fn now_ms() -> f64 {
    web_sys::window()
        .and_then(|w| w.performance())
        .map(|p| p.now())
        .unwrap_or(0.0)
}

fn storage() -> Option<web_sys::Storage> {
    web_sys::window()?.local_storage().ok()?
}

fn load_projects_from_storage() -> Vec<ProjectMeta> {
    if let Some(st) = storage() {
        if let Ok(Some(raw)) = st.get_item(PROJECTS_KEY) {
            if let Ok(list) = serde_json::from_str::<Vec<ProjectMeta>>(&raw) {
                if !list.is_empty() {
                    return list;
                }
            }
        }
    }
    let starter = ProjectMeta::new_starter("moa-starter", now_iso());
    let demo = generate_demo_glyphs();
    save_projects_to_storage(&[starter.clone()]);
    save_glyphs_to_storage(&starter.id, &demo);
    vec![starter]
}

fn save_projects_to_storage(projects: &[ProjectMeta]) {
    if let Some(st) = storage() {
        if let Ok(json) = serde_json::to_string(projects) {
            let _ = st.set_item(PROJECTS_KEY, &json);
        }
    }
}

pub fn load_glyphs_from_storage(project_id: &str) -> BTreeMap<String, GlyphRecord> {
    if let Some(st) = storage() {
        if let Ok(Some(raw)) = st.get_item(&format!("{GLYPHS_PREFIX}{project_id}")) {
            if let Ok(map) = serde_json::from_str::<BTreeMap<String, GlyphRecord>>(&raw) {
                return map;
            }
        }
    }
    if project_id == "moa-starter" {
        let demo = generate_demo_glyphs();
        save_glyphs_to_storage(project_id, &demo);
        return demo;
    }
    BTreeMap::new()
}

pub fn save_glyphs_to_storage(project_id: &str, glyphs: &BTreeMap<String, GlyphRecord>) {
    if let Some(st) = storage() {
        if let Ok(json) = serde_json::to_string(glyphs) {
            let _ = st.set_item(&format!("{GLYPHS_PREFIX}{project_id}"), &json);
        }
    }
}

#[derive(Clone, Copy)]
pub struct StudioState {
    pub route: RwSignal<Route>,
    pub projects: RwSignal<Vec<ProjectMeta>>,
    pub active_project_id: RwSignal<String>,
    pub glyphs: RwSignal<BTreeMap<String, GlyphRecord>>,
    pub style: RwSignal<StyleSettings>,
    pub revision: RwSignal<u64>,
    pub show_new_modal: RwSignal<bool>,
    pub show_cmd_palette: RwSignal<bool>,
    pub toast: RwSignal<Option<String>>,
}

impl StudioState {
    pub fn init() -> Self {
        let initial_hash = web_sys::window()
            .and_then(|w| w.location().hash().ok())
            .unwrap_or_default();
        let initial_route = Route::parse_hash(&initial_hash);
        let initial_projects = load_projects_from_storage();
        let first_id = match &initial_route {
            Route::Studio { project_id, .. }
                if initial_projects.iter().any(|p| &p.id == project_id) =>
            {
                project_id.clone()
            }
            _ => initial_projects[0].id.clone(),
        };
        let initial_style = initial_projects
            .iter()
            .find(|p| p.id == first_id)
            .map(|p| p.style.clone())
            .unwrap_or_default();
        let initial_glyphs = load_glyphs_from_storage(&first_id);

        Self {
            route: RwSignal::new(initial_route),
            projects: RwSignal::new(initial_projects),
            active_project_id: RwSignal::new(first_id),
            glyphs: RwSignal::new(initial_glyphs),
            style: RwSignal::new(initial_style),
            revision: RwSignal::new(1),
            show_new_modal: RwSignal::new(false),
            show_cmd_palette: RwSignal::new(false),
            toast: RwSignal::new(None),
        }
    }

    pub fn navigate(&self, next: Route) {
        if let Route::Studio { ref project_id, .. } = next {
            self.select_project(project_id);
        }
        if let Some(w) = web_sys::window() {
            let _ = w.location().set_hash(&next.to_hash());
            w.scroll_to_with_x_and_y(0.0, 0.0);
        }
        self.route.set(next);
    }

    pub fn select_project(&self, project_id: &str) {
        if self.active_project_id.get_untracked() == project_id {
            return;
        }
        let list = self.projects.get_untracked();
        if let Some(meta) = list.iter().find(|p| p.id == project_id) {
            self.active_project_id.set(meta.id.clone());
            self.style.set(meta.style.clone());
            self.glyphs.set(load_glyphs_from_storage(&meta.id));
            self.revision.update(|r| *r += 1);
        }
    }

    pub fn active_project(&self) -> ProjectMeta {
        let id = self.active_project_id.get();
        let list = self.projects.get();
        list.into_iter()
            .find(|p| p.id == id)
            .unwrap_or_else(|| ProjectMeta::new_starter("moa-starter", now_iso()))
    }

    pub fn quick_done_count(&self) -> usize {
        let g = self.glyphs.get();
        quick_jamo_catalog()
            .iter()
            .filter(|it| g.contains_key(&it.key))
            .count()
    }

    pub fn flash(&self, msg: impl Into<String>) {
        let m = msg.into();
        self.toast.set(Some(m));
        let toast_sig = self.toast;
        if let Some(w) = web_sys::window() {
            let cb = Closure::once_into_js(move || {
                toast_sig.set(None);
            });
            let _ = w.set_timeout_with_callback_and_timeout_and_arguments_0(
                cb.unchecked_ref(),
                3200,
            );
        }
    }

    pub fn create_project(
        &self,
        name: String,
        family_ko: String,
        family_en: String,
        author: String,
        seed_demo: bool,
    ) -> ProjectMeta {
        let now = now_iso();
        let id = format!("moa-{}", (js_sys::Date::now() as u64));
        let meta = ProjectMeta {
            id: id.clone(),
            name: if name.trim().is_empty() {
                "새 손글씨 서체".into()
            } else {
                name.trim().into()
            },
            family_name_en: if family_en.trim().is_empty() {
                "MoaCustomFont".into()
            } else {
                family_en.trim().into()
            },
            family_name_ko: if family_ko.trim().is_empty() {
                "새손글씨체".into()
            } else {
                family_ko.trim().into()
            },
            style_name: "Regular".into(),
            author: if author.trim().is_empty() {
                "MOA Type User".into()
            } else {
                author.trim().into()
            },
            version: "1.0".into(),
            license_text: "SIL Open Font License 1.1".into(),
            style: StyleSettings::default(),
            style_dna: Default::default(),
            created_at: now.clone(),
            updated_at: now,
        };
        let glyphs = if seed_demo {
            generate_demo_glyphs()
        } else {
            BTreeMap::new()
        };
        save_glyphs_to_storage(&id, &glyphs);
        self.projects.update(|list| {
            list.insert(0, meta.clone());
            save_projects_to_storage(list);
        });
        self.active_project_id.set(id);
        self.style.set(meta.style.clone());
        self.glyphs.set(glyphs);
        self.revision.update(|r| *r += 1);
        self.flash(format!("'{}' 서체 프로젝트가 생성되었습니다.", meta.name));
        meta
    }

    pub fn update_active_meta(&self, f: impl FnOnce(&mut ProjectMeta)) {
        let pid = self.active_project_id.get_untracked();
        let now = now_iso();
        self.projects.update(|list| {
            if let Some(p) = list.iter_mut().find(|p| p.id == pid) {
                f(p);
                p.updated_at = now;
            }
            save_projects_to_storage(list);
        });
        self.revision.update(|r| *r += 1);
    }

    pub fn delete_project(&self, project_id: &str) {
        if let Some(st) = storage() {
            let _ = st.remove_item(&format!("{GLYPHS_PREFIX}{project_id}"));
        }
        self.projects.update(|list| {
            list.retain(|p| p.id != project_id);
            if list.is_empty() {
                let starter = ProjectMeta::new_starter("moa-starter", now_iso());
                save_glyphs_to_storage(&starter.id, &generate_demo_glyphs());
                list.push(starter);
            }
            save_projects_to_storage(list);
        });
        let first = self.projects.get_untracked()[0].clone();
        self.active_project_id.set(first.id.clone());
        self.style.set(first.style);
        self.glyphs.set(load_glyphs_from_storage(&first.id));
        self.revision.update(|r| *r += 1);
        self.flash("프로젝트가 삭제되었습니다.");
    }

    pub fn save_glyph(&self, mut record: GlyphRecord) {
        let pid = self.active_project_id.get_untracked();
        record.updated_at = now_iso();
        self.glyphs.update(|map| {
            map.insert(record.key.clone(), record);
            save_glyphs_to_storage(&pid, map);
        });
        self.revision.update(|r| *r += 1);
    }

    pub fn save_glyphs_batch(&self, records: Vec<GlyphRecord>) {
        let pid = self.active_project_id.get_untracked();
        let now = now_iso();
        self.glyphs.update(|map| {
            for mut r in records {
                r.updated_at = now.clone();
                map.insert(r.key.clone(), r);
            }
            save_glyphs_to_storage(&pid, map);
        });
        self.revision.update(|r| *r += 1);
    }

    pub fn delete_glyph(&self, key: &str) {
        let pid = self.active_project_id.get_untracked();
        self.glyphs.update(|map| {
            map.remove(key);
            save_glyphs_to_storage(&pid, map);
        });
        self.revision.update(|r| *r += 1);
    }

    pub fn seed_missing_demo(&self) -> usize {
        let pid = self.active_project_id.get_untracked();
        let demo = generate_demo_glyphs();
        let mut added = 0usize;
        self.glyphs.update(|map| {
            for (k, v) in demo {
                if !map.contains_key(&k) {
                    map.insert(k, v);
                    added += 1;
                }
            }
            save_glyphs_to_storage(&pid, map);
        });
        self.revision.update(|r| *r += 1);
        self.flash(format!("비어 있는 기본 자소 {added}개를 데모 획으로 채웠습니다."));
        added
    }

    pub fn export_project_bundle(&self, project_id: &str) {
        let list = self.projects.get_untracked();
        let Some(meta) = list.into_iter().find(|p| p.id == project_id) else {
            return;
        };
        let glyphs = load_glyphs_from_storage(project_id);
        let bundle = ProjectBundle { meta: meta.clone(), glyphs };
        if let Ok(json) = serde_json::to_vec_pretty(&bundle) {
            let fname = format!("{}.moa.json", meta.family_name_en);
            trigger_download(&fname, &json, "application/json");
            self.flash(format!("'{fname}' 백업 파일을 다운로드했습니다."));
        }
    }

    pub fn import_project_bundle_json(&self, json_str: &str) -> Result<ProjectMeta, String> {
        let mut bundle: ProjectBundle =
            serde_json::from_str(json_str).map_err(|e| format!("백업 JSON 파싱 실패: {e}"))?;
        let now = now_iso();
        bundle.meta.id = format!("moa-imp-{}", js_sys::Date::now() as u64);
        bundle.meta.updated_at = now;
        save_glyphs_to_storage(&bundle.meta.id, &bundle.glyphs);
        self.projects.update(|list| {
            list.insert(0, bundle.meta.clone());
            save_projects_to_storage(list);
        });
        self.active_project_id.set(bundle.meta.id.clone());
        self.style.set(bundle.meta.style.clone());
        self.glyphs.set(bundle.glyphs);
        self.revision.update(|r| *r += 1);
        self.flash(format!("'{}' 프로젝트를 복원했습니다.", bundle.meta.name));
        Ok(bundle.meta)
    }
}

/// Load a Rust-compiled TrueType (`.ttf`) byte slice directly into `document.fonts` via Web Font Loading API!
pub fn load_dynamic_ttf_font(
    ttf_bytes: Vec<u8>,
    family_name: String,
    on_loaded: impl FnOnce(String) + 'static,
) {
    spawn_local(async move {
        let arr = Uint8Array::from(ttf_bytes.as_slice());
        let Ok(face) = FontFace::new_with_array_buffer_view(&family_name, &arr) else {
            return;
        };
        let Ok(promise) = face.load() else {
            return;
        };
        if wasm_bindgen_futures::JsFuture::from(promise).await.is_ok() {
            if let Some(doc) = web_sys::window().and_then(|w| w.document()) {
                let fonts = doc.fonts();
                let _ = fonts.add(&face);
                on_loaded(family_name);
            }
        }
    });
}

/// Trigger a browser download of binary bytes (e.g. compiled `.ttf` or `.moa.json`).
pub fn trigger_download(filename: &str, bytes: &[u8], mime: &str) {
    let Some(doc) = web_sys::window().and_then(|w| w.document()) else {
        return;
    };
    let uint8 = Uint8Array::from(bytes);
    let parts = Array::new();
    parts.push(&uint8.buffer());
    let bag = BlobPropertyBag::new();
    bag.set_type(mime);
    let Ok(blob) = Blob::new_with_u8_array_sequence_and_options(&parts, &bag) else {
        return;
    };
    let Ok(url) = Url::create_object_url_with_blob(&blob) else {
        return;
    };
    if let Ok(el) = doc.create_element("a") {
        if let Ok(a) = el.dyn_into::<HtmlAnchorElement>() {
            a.set_href(&url);
            a.set_download(filename);
            let _ = doc.body().map(|b| b.append_child(&a));
            a.click();
            a.remove();
        }
    }
    let _ = Url::revoke_object_url(&url);
}
