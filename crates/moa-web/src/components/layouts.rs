use crate::components::brand_mark::BrandMark;
use crate::state::{Route, StudioState, StudioTab};
use leptos::prelude::*;

#[component]
pub fn PublicLayout(state: StudioState, children: Children) -> impl IntoView {
    let quick_start = move |_| {
        let pid = state.active_project_id.get_untracked();
        state.navigate(Route::Studio {
            project_id: pid,
            tab: StudioTab::Sentence,
            override_char: None,
        });
    };

    view! {
        <div class="min-h-screen">
            <div class="wasm-banner">
                <div class="wasm-banner-inner">
                    <span>
                        <span class="wasm-pill">"서버 미저장"</span>
                        "작성한 손글씨는 어디 서버에도 저장·전송되지 않으며, 내 브라우저 안에서만 안전하게 폰트로 만들어집니다."
                    </span>
                </div>
            </div>

            <header class="pub-header">
                <div class="pub-header-inner">
                    <button
                        type="button"
                        on:click=move |_| state.navigate(Route::Landing)
                        style="background:none;border:none;padding:0;cursor:pointer;text-align:left;"
                    >
                        <BrandMark subtitle="내 손글씨 한글 폰트 공방" />
                    </button>

                    <nav class="nav-links">
                        <button
                            type="button"
                            class=move || if state.route.get() == Route::Landing { "nav-link active" } else { "nav-link" }
                            on:click=move |_| state.navigate(Route::Landing)
                        >
                            "소개"
                        </button>
                        <button
                            type="button"
                            class=move || if state.route.get() == Route::Projects { "nav-link active" } else { "nav-link" }
                            on:click=move |_| state.navigate(Route::Projects)
                        >
                            "서체 서재 "
                            <span class="badge badge-neutral" style="margin-left:4px;">
                                {move || state.projects.get().len()}
                            </span>
                        </button>
                        <button
                            type="button"
                            class="nav-link"
                            on:click=move |_| {
                                let pid = state.active_project_id.get_untracked();
                                state.navigate(Route::Studio {
                                    project_id: pid,
                                    tab: StudioTab::Playground,
                                    override_char: None,
                                });
                            }
                        >
                            "라이브 시편실"
                        </button>
                    </nav>

                    <div style="display:flex;align-items:center;gap:8px;">
                        <button
                            type="button"
                            class="btn btn-outline"
                            on:click=move |_| state.show_new_modal.set(true)
                        >
                            "+ 새 서체"
                        </button>
                        <button type="button" class="btn btn-primary" on:click=quick_start>
                            "스튜디오 열기 →"
                        </button>
                    </div>
                </div>
            </header>

            <main class="flex-1">{children()}</main>

            <footer class="pub-footer">
                <div class="container" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
                    <div style="display:flex;align-items:center;gap:12px;">
                        <BrandMark compact=true />
                        <div>
                            <div style="font-weight:700;color:var(--ink-2);">"MOA Type (모아) — 내 손글씨 한글 폰트 공방"</div>
                            <div style="font-size:11px;margin-top:2px;">"어디 서버에도 저장되지 않고 내 브라우저 안에서 안전하게 만드는 11,172자 한글·영문 폰트"</div>
                        </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:16px;font-size:12px;">
                        <span class="text-ink-3">"외부 서버 저장 없음"</span>
                        <a
                            href="https://github.com/ll7098ll/moa-type"
                            target="_blank"
                            rel="noreferrer"
                            style="font-weight:700;color:var(--ink);text-decoration:underline;text-underline-offset:3px;"
                        >
                            "GitHub 저장소 ↗"
                        </a>
                    </div>
                </div>
            </footer>
        </div>
    }
}

#[component]
pub fn AtelierLayout(
    state: StudioState,
    active_tab: Signal<StudioTab>,
    children: Children,
) -> impl IntoView {
    let collapsed = RwSignal::new(false);

    let go_tab = move |tab: StudioTab| {
        let pid = state.active_project_id.get_untracked();
        state.navigate(Route::Studio {
            project_id: pid,
            tab,
            override_char: None,
        });
    };

    let nav_items = [
        (StudioTab::Overview, "스튜디오 홈", "홈", "◈", None),
        (StudioTab::Sentence, "문장 작성실", "문장", "✦", Some("5줄")),
        (StudioTab::Glyphs, "자소·글자 공방", "공방", "✎", None),
        (StudioTab::Playground, "라이브 시편실", "시편", "◉", Some("실시간")),
        (StudioTab::Scan, "종이 스캔실", "스캔", "▦", None),
        (StudioTab::Export, "폰트 만들기", "내보내기", "⬇", Some("TTF")),
    ];

    view! {
        <div class="min-h-screen">
            <header class="atelier-header">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                    <button
                        type="button"
                        on:click=move |_| state.navigate(Route::Landing)
                        style="background:none;border:none;padding:0;cursor:pointer;"
                        title="소개 페이지"
                    >
                        <BrandMark compact=true />
                    </button>

                    <span class="text-ink-3" style="font-size:12px;">"/"</span>

                    <button
                        type="button"
                        class="btn btn-ghost btn-sm"
                        on:click=move |_| state.navigate(Route::Projects)
                    >
                        "서체 서재"
                    </button>

                    <span class="text-ink-3" style="font-size:12px;">"/"</span>

                    <select
                        class="select"
                        style="width:auto;max-width:220px;padding:6px 10px;font-size:12px;font-weight:700;"
                        prop:value=move || state.active_project_id.get()
                        on:change=move |ev| {
                            let pid = event_target_value(&ev);
                            state.navigate(Route::Studio {
                                project_id: pid,
                                tab: StudioTab::Overview,
                                override_char: None,
                            });
                        }
                    >
                        <For
                            each=move || state.projects.get()
                            key=|p| p.id.clone()
                            children=|p| {
                                let label = format!("{} ({})", p.name, p.family_name_ko);
                                view! { <option value=p.id>{label}</option> }
                            }
                        />
                    </select>

                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        on:click=move |_| state.show_new_modal.set(true)
                        title="새 서체 프로젝트"
                    >
                        "+"
                    </button>
                </div>

                <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                    <span class="badge badge-teal" title="작성한 손글씨는 외부 서버로 전송되거나 저장되지 않습니다">"서버 미저장"</span>

                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        on:click=move |_| go_tab(StudioTab::Glyphs)
                    >
                        <span>"기본 자소"</span>
                        <span class="font-mono text-brand">
                            {move || format!("{}/67", state.quick_done_count())}
                        </span>
                    </button>

                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        on:click=move |_| state.show_cmd_palette.set(true)
                    >
                        "빠른 이동 "
                        <span class="font-mono text-ink-3">"⌘K"</span>
                    </button>

                    <button
                        type="button"
                        class="btn btn-anchor btn-sm"
                        on:click=move |_| go_tab(StudioTab::Export)
                    >
                        "폰트 받기 ⬇"
                    </button>
                </div>
            </header>

            <div class="atelier-body">
                <aside class=move || if collapsed.get() { "atelier-rail collapsed" } else { "atelier-rail" }>
                    <div style="display:flex;flex-direction:column;gap:4px;">
                        <Show when=move || !collapsed.get()>
                            <div class="rail-section-label">"Atelier Workflow"</div>
                        </Show>
                        {nav_items.into_iter().map(|(tab, label, _short, icon, badge)| {
                            let tab_for_click = tab.clone();
                            let tab_for_class = tab.clone();
                            view! {
                                <button
                                    type="button"
                                    class=move || if active_tab.get() == tab_for_class { "rail-item active" } else { "rail-item" }
                                    on:click=move |_| go_tab(tab_for_click.clone())
                                    title=label
                                >
                                    <span style="display:flex;align-items:center;gap:9px;min-width:0;">
                                        <span style="font-size:14px;width:18px;text-align:center;">{icon}</span>
                                        <Show when=move || !collapsed.get()>
                                            <span>{label}</span>
                                        </Show>
                                    </span>
                                    {badge.map(|b| view! {
                                        <Show when=move || !collapsed.get()>
                                            <span class="badge badge-anchor" style="font-size:9.5px;padding:1px 6px;">{b}</span>
                                        </Show>
                                    })}
                                </button>
                            }
                        }).collect_view()}

                        <Show when=move || !collapsed.get()>
                            <div style="margin-top:14px;padding:12px;border-radius:12px;background:var(--paper);border:1px solid var(--hairline);">
                                <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:6px;">
                                    <span style="font-weight:700;color:var(--ink-2);">"11,172자 준비율"</span>
                                    <span class="font-mono" style="font-weight:800;">
                                        {move || format!("{}%", (state.quick_done_count() * 100 / 67).min(100))}
                                    </span>
                                </div>
                                <div class="progress-track">
                                    <div
                                        class="progress-fill"
                                        style=move || {
                                            let pct = (state.quick_done_count() * 100 / 67).min(100);
                                            let color = if pct >= 100 { "var(--teal)" } else { "var(--anchor)" };
                                            format!("width:{pct}%;background:{color};")
                                        }
                                    />
                                </div>
                                <div style="font-size:10.5px;color:var(--ink-3);margin-top:6px;">
                                    {move || {
                                        let done = state.quick_done_count();
                                        if done >= 67 {
                                            "완성형 폰트 바로 만들기 가능".to_string()
                                        } else {
                                            format!("기본 자소 {}개 남음", 67 - done)
                                        }
                                    }}
                                </div>
                            </div>
                        </Show>
                    </div>

                    <div style="border-top:1px solid var(--hairline);padding-top:10px;display:flex;flex-direction:column;gap:4px;">
                        <Show when=move || !collapsed.get()>
                            <button type="button" class="rail-item" on:click=move |_| state.navigate(Route::Projects)>
                                <span>"▤ 서체 서재"</span>
                            </button>
                            <button type="button" class="rail-item" on:click=move |_| state.navigate(Route::Landing)>
                                <span>"← 소개 페이지"</span>
                            </button>
                            <a
                                href="https://github.com/ll7098ll/moa-type"
                                target="_blank"
                                rel="noreferrer"
                                class="rail-item"
                            >
                                <span>"GitHub 저장소 ↗"</span>
                            </a>
                        </Show>
                        <button
                            type="button"
                            class="rail-item"
                            on:click=move |_| collapsed.update(|c| *c = !*c)
                        >
                            <span>{move || if collapsed.get() { "»" } else { "« 레일 접기" }}</span>
                        </button>
                    </div>
                </aside>

                <main class="atelier-main">
                    <div class="atelier-main-inner">{children()}</div>
                </main>
            </div>

            <nav class="mobile-dock">
                {[
                    (StudioTab::Sentence, "문장"),
                    (StudioTab::Glyphs, "공방"),
                    (StudioTab::Playground, "시편"),
                    (StudioTab::Scan, "스캔"),
                    (StudioTab::Export, "빌드"),
                ].into_iter().map(|(tab, label)| {
                    let t1 = tab.clone();
                    let t2 = tab.clone();
                    view! {
                        <button
                            type="button"
                            class="btn btn-ghost btn-sm"
                            style=move || if active_tab.get() == t1 { "color:var(--brand);font-weight:800;" } else { "" }
                            on:click=move |_| go_tab(t2.clone())
                        >
                            {label}
                        </button>
                    }
                }).collect_view()}
            </nav>
        </div>
    }
}
