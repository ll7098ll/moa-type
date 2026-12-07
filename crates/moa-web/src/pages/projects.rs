use crate::state::{load_glyphs_from_storage, Route, StudioState, StudioTab};
use leptos::prelude::*;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsCast;
use web_sys::{FileReader, HtmlInputElement};

#[component]
pub fn ProjectsPage(state: StudioState) -> impl IntoView {
    let query = RwSignal::new(String::new());
    let confirm_delete = RwSignal::new(Option::<String>::None);

    let on_import_file = move |ev: web_sys::Event| {
        let Some(input) = ev
            .target()
            .and_then(|t| t.dyn_into::<HtmlInputElement>().ok())
        else {
            return;
        };
        let Some(files) = input.files() else { return };
        let Some(file) = files.get(0) else { return };
        let Ok(reader) = FileReader::new() else { return };
        let reader_clone = reader.clone();
        let cb = Closure::once(move |_: web_sys::Event| {
            if let Ok(val) = reader_clone.result() {
                if let Some(txt) = val.as_string() {
                    match state.import_project_bundle_json(&txt) {
                        Ok(meta) => state.navigate(Route::Studio {
                            project_id: meta.id,
                            tab: StudioTab::Overview,
                            override_char: None,
                        }),
                        Err(e) => state.flash(e),
                    }
                }
            }
        });
        reader.set_onload(Some(cb.as_ref().unchecked_ref()));
        cb.forget();
        let _ = reader.read_as_text(&file);
        input.set_value("");
    };

    view! {
        <div class="container" style="padding:36px 20px 64px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;padding-bottom:22px;border-bottom:1px solid var(--hairline);margin-bottom:28px;">
                <div>
                    <span class="font-mono text-anchor" style="font-size:11px;font-weight:700;letter-spacing:0.08em;">"TYPEFACE LIBRARY"</span>
                    <h1 class="font-display" style="font-size:32px;font-weight:800;margin:4px 0 6px;">"나의 서체 서재"</h1>
                    <p style="font-size:13px;color:var(--ink-2);margin:0;">
                        "모든 프로젝트는 브라우저 로컬 저장소에 보관되며, .moa.json 백업으로 다른 기기로 자유롭게 옮길 수 있습니다."
                    </p>
                </div>

                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <input
                        class="input"
                        style="width:200px;"
                        placeholder="서체 이름 검색..."
                        prop:value=move || query.get()
                        on:input=move |e| query.set(event_target_value(&e))
                    />
                    <label class="btn btn-outline" style="cursor:pointer;">
                        "↑ .moa.json 복원"
                        <input type="file" accept=".json" style="display:none;" on:change=on_import_file />
                    </label>
                    <button type="button" class="btn btn-anchor" on:click=move |_| state.show_new_modal.set(true)>
                        "+ 새 서체 만들기"
                    </button>
                </div>
            </div>

            <div class="grid-3">
                <For
                    each=move || {
                        let q = query.get().trim().to_lowercase();
                        state
                            .projects
                            .get()
                            .into_iter()
                            .filter(move |p| {
                                q.is_empty()
                                    || p.name.to_lowercase().contains(&q)
                                    || p.family_name_ko.to_lowercase().contains(&q)
                                    || p.family_name_en.to_lowercase().contains(&q)
                            })
                            .collect::<Vec<_>>()
                    }
                    key=|p| p.id.clone()
                    children=move |proj| {
                        let pid = proj.id.clone();
                        let pid_open = pid.clone();
                        let pid_play = pid.clone();
                        let pid_exp = pid.clone();
                        let pid_del = pid.clone();
                        let pid_chk = pid.clone();
                        let pid_conf = pid.clone();
                        let glyph_count = load_glyphs_from_storage(&pid).len();
                        let pct = ((glyph_count * 100) / 67).min(100);
                        view! {
                            <div class="card" style="padding:0;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;">
                                <div
                                    class="paper-grid"
                                    style="padding:20px;border-bottom:1px solid var(--hairline);cursor:pointer;"
                                    on:click=move |_| state.navigate(Route::Studio {
                                        project_id: pid_open.clone(),
                                        tab: StudioTab::Overview,
                                        override_char: None,
                                    })
                                >
                                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                                        <span class="font-mono text-ink-3" style="font-size:10.5px;">
                                            {format!("{} · v{}", proj.family_name_en, proj.version)}
                                        </span>
                                        {if proj.style_dna.calibrated {
                                            view! { <span class="badge badge-ochre">"DNA 계측됨"</span> }.into_any()
                                        } else {
                                            view! { <span class="badge badge-neutral">{proj.style_name.clone()}</span> }.into_any()
                                        }}
                                    </div>
                                    <div class="font-display" style="font-size:26px;font-weight:800;margin-top:12px;">
                                        {proj.family_name_ko.clone()}
                                    </div>
                                    <div style="font-size:12px;color:var(--ink-2);margin-top:2px;">{proj.name.clone()}</div>
                                </div>

                                <div style="padding:18px;display:flex;flex-direction:column;gap:14px;">
                                    <div>
                                        <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:6px;">
                                            <span class="text-ink-2">"저장된 글리프"</span>
                                            <span class="font-mono" style="font-weight:700;">{format!("{glyph_count}개")}</span>
                                        </div>
                                        <div class="progress-track">
                                            <div
                                                class="progress-fill"
                                                style=format!(
                                                    "width:{pct}%;background:{};",
                                                    if glyph_count >= 67 { "var(--teal)" } else { "var(--anchor)" }
                                                )
                                            />
                                        </div>
                                        <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--ink-3);margin-top:6px;">
                                            <span>{format!("제작자: {}", proj.author)}</span>
                                            <span class="font-mono">{proj.updated_at.chars().take(10).collect::<String>()}</span>
                                        </div>
                                    </div>

                                    {move || {
                                        if confirm_delete.get().as_deref() == Some(pid_chk.as_str()) {
                                            let pdel = pid_del.clone();
                                            view! {
                                                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:10px;background:var(--rose-soft);font-size:12px;">
                                                    <span style="color:var(--rose);font-weight:700;">"정말 삭제할까요?"</span>
                                                    <div style="display:flex;gap:6px;">
                                                        <button type="button" class="btn btn-outline btn-sm" on:click=move |_| confirm_delete.set(None)>"취소"</button>
                                                        <button
                                                            type="button"
                                                            class="btn btn-danger btn-sm"
                                                            on:click=move |_| {
                                                                state.delete_project(&pdel);
                                                                confirm_delete.set(None);
                                                            }
                                                        >
                                                            "삭제"
                                                        </button>
                                                    </div>
                                                </div>
                                            }.into_any()
                                        } else {
                                            let p_ov = pid_play.clone();
                                            let p_pg = pid_play.clone();
                                            let p_ex = pid_exp.clone();
                                            let p_cf = pid_conf.clone();
                                            view! {
                                                <div style="display:flex;gap:6px;">
                                                    <button
                                                        type="button"
                                                        class="btn btn-primary btn-sm"
                                                        style="flex:1;"
                                                        on:click=move |_| state.navigate(Route::Studio {
                                                            project_id: p_ov.clone(),
                                                            tab: StudioTab::Overview,
                                                            override_char: None,
                                                        })
                                                    >
                                                        "스튜디오 열기 →"
                                                    </button>
                                                    <button
                                                        type="button"
                                                        class="btn btn-outline btn-sm"
                                                        title="시편실"
                                                        on:click=move |_| state.navigate(Route::Studio {
                                                            project_id: p_pg.clone(),
                                                            tab: StudioTab::Playground,
                                                            override_char: None,
                                                        })
                                                    >
                                                        "◉"
                                                    </button>
                                                    <button
                                                        type="button"
                                                        class="btn btn-outline btn-sm"
                                                        title=".moa.json 백업"
                                                        on:click=move |_| state.export_project_bundle(&p_ex)
                                                    >
                                                        "⬇"
                                                    </button>
                                                    <button
                                                        type="button"
                                                        class="btn btn-danger btn-sm"
                                                        title="삭제"
                                                        on:click=move |_| confirm_delete.set(Some(p_cf.clone()))
                                                    >
                                                        "✕"
                                                    </button>
                                                </div>
                                            }.into_any()
                                        }
                                    }}
                                </div>
                            </div>
                        }
                    }
                />
            </div>
        </div>
    }
}
