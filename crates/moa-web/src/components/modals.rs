use crate::state::{Route, StudioState, StudioTab};
use leptos::prelude::*;

#[component]
pub fn NewProjectModal(state: StudioState) -> impl IntoView {
    let name = RwSignal::new(String::from("나의 새 손글씨"));
    let fam_ko = RwSignal::new(String::from("나의손글씨체"));
    let fam_en = RwSignal::new(String::from("MyMoaHand"));
    let author = RwSignal::new(String::from("MOA Type User"));
    let seed_demo = RwSignal::new(true);

    let on_submit = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let meta = state.create_project(
            name.get_untracked(),
            fam_ko.get_untracked(),
            fam_en.get_untracked(),
            author.get_untracked(),
            seed_demo.get_untracked(),
        );
        state.show_new_modal.set(false);
        state.navigate(Route::Studio {
            project_id: meta.id,
            tab: StudioTab::Sentence,
            override_char: None,
        });
    };

    view! {
        <Show when=move || state.show_new_modal.get()>
            <div class="modal-backdrop" on:click=move |_| state.show_new_modal.set(false)>
                <div class="modal-card" on:click=move |ev| ev.stop_propagation()>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
                        <h2 class="font-display" style="margin:0;font-size:18px;font-weight:800;">"새 손글씨 서체 프로젝트"</h2>
                        <button type="button" class="btn btn-ghost btn-sm" on:click=move |_| state.show_new_modal.set(false)>"✕"</button>
                    </div>

                    <form on:submit=on_submit style="display:flex;flex-direction:column;gap:12px;">
                        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                            "프로젝트 이름"
                            <input class="input" prop:value=move || name.get() on:input=move |e| name.set(event_target_value(&e)) />
                        </label>
                        <div class="grid-2" style="gap:10px;">
                            <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                                "한글 패밀리명 (HWP·Windows)"
                                <input class="input" prop:value=move || fam_ko.get() on:input=move |e| fam_ko.set(event_target_value(&e)) />
                            </label>
                            <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                                "영문 패밀리명 (PostScript)"
                                <input class="input" prop:value=move || fam_en.get() on:input=move |e| fam_en.set(event_target_value(&e)) />
                            </label>
                        </div>
                        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                            "제작자 이름"
                            <input class="input" prop:value=move || author.get() on:input=move |e| author.set(event_target_value(&e)) />
                        </label>
                        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;padding:10px;border-radius:10px;background:var(--paper);border:1px solid var(--hairline);cursor:pointer;">
                            <input
                                type="checkbox"
                                prop:checked=move || seed_demo.get()
                                on:change=move |e| seed_demo.set(event_target_checked(&e))
                            />
                            <span>"기본 175자 데모 시드로 채워 시작 (즉시 시편 확인·빌드 가능)"</span>
                        </label>

                        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
                            <button type="button" class="btn btn-outline" on:click=move |_| state.show_new_modal.set(false)>"취소"</button>
                            <button type="submit" class="btn btn-brand">"프로젝트 만들기 →"</button>
                        </div>
                    </form>
                </div>
            </div>
        </Show>
    }
}

#[component]
pub fn CommandPalette(state: StudioState) -> impl IntoView {
    let query = RwSignal::new(String::new());

    let go = move |route: Route| {
        state.show_cmd_palette.set(false);
        query.set(String::new());
        state.navigate(route);
    };

    view! {
        <Show when=move || state.show_cmd_palette.get()>
            <div class="modal-backdrop" on:click=move |_| state.show_cmd_palette.set(false)>
                <div class="modal-card" style="max-width:520px;padding:18px;" on:click=move |ev| ev.stop_propagation()>
                    <input
                        class="input"
                        placeholder="작업실 또는 프로젝트 검색... (ESC로 닫기)"
                        prop:value=move || query.get()
                        on:input=move |e| query.set(event_target_value(&e))
                    />
                    <div style="display:flex;flex-direction:column;gap:4px;margin-top:12px;max-height:300px;overflow-y:auto;">
                        {move || {
                            let q = query.get().to_lowercase();
                            let pid = state.active_project_id.get();
                            let actions: Vec<(&'static str, Route)> = vec![
                                ("소개 페이지 (Landing)", Route::Landing),
                                ("서체 서재 (Projects)", Route::Projects),
                                ("스튜디오 홈 (Overview)", Route::Studio { project_id: pid.clone(), tab: StudioTab::Overview, override_char: None }),
                                ("골든 5줄 문장 작성실 (Sentence)", Route::Studio { project_id: pid.clone(), tab: StudioTab::Sentence, override_char: None }),
                                ("자소·글자 공방 (Glyphs)", Route::Studio { project_id: pid.clone(), tab: StudioTab::Glyphs, override_char: None }),
                                ("라이브 시편실 & 스타일 튜너 (Playground)", Route::Studio { project_id: pid.clone(), tab: StudioTab::Playground, override_char: None }),
                                ("브라우저 종이 스캔실 (Scanner)", Route::Studio { project_id: pid.clone(), tab: StudioTab::Scan, override_char: None }),
                                ("TTF 빌드 & 100점 검증실 (Export)", Route::Studio { project_id: pid, tab: StudioTab::Export, override_char: None }),
                            ];
                            actions
                                .into_iter()
                                .filter(|(lbl, _)| q.is_empty() || lbl.to_lowercase().contains(&q))
                                .map(|(lbl, r)| {
                                    view! {
                                        <button
                                            type="button"
                                            class="rail-item"
                                            on:click=move |_| go(r.clone())
                                        >
                                            <span>{lbl}</span>
                                            <span class="font-mono text-ink-3" style="font-size:10px;">"↵"</span>
                                        </button>
                                    }
                                })
                                .collect_view()
                        }}
                    </div>
                </div>
            </div>
        </Show>
    }
}
