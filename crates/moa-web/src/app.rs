use crate::components::layouts::{AtelierLayout, PublicLayout};
use crate::components::modals::{CommandPalette, NewProjectModal};
use crate::pages::{
    export::ExportPage, glyphs::GlyphWorkshopPage, landing::LandingPage,
    overview::StudioOverviewPage, playground::PlaygroundPage, projects::ProjectsPage,
    scanner::PaperScannerPage, sentence::SentenceWorkspacePage,
};
use crate::state::{Route, StudioState, StudioTab};
use leptos::prelude::*;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsCast;
use web_sys::KeyboardEvent;

#[component]
pub fn App() -> impl IntoView {
    let state = StudioState::init();

    // Sync browser hashchange (back/forward buttons)
    Effect::new(move |_| {
        if let Some(w) = web_sys::window() {
            let on_hash = Closure::<dyn Fn()>::new(move || {
                if let Some(win) = web_sys::window() {
                    if let Ok(h) = win.location().hash() {
                        let parsed = Route::parse_hash(&h);
                        if let Route::Studio { ref project_id, .. } = parsed {
                            state.select_project(project_id);
                        }
                        state.route.set(parsed);
                    }
                }
            });
            let _ = w.add_event_listener_with_callback("hashchange", on_hash.as_ref().unchecked_ref());
            on_hash.forget();

            // Global Ctrl+K / Cmd+K shortcut + Escape to close modals
            let on_key = Closure::<dyn Fn(KeyboardEvent)>::new(move |ev: KeyboardEvent| {
                if (ev.meta_key() || ev.ctrl_key()) && ev.key().eq_ignore_ascii_case("k") {
                    ev.prevent_default();
                    state.show_cmd_palette.update(|v| *v = !*v);
                } else if ev.key() == "Escape" {
                    state.show_cmd_palette.set(false);
                    state.show_new_modal.set(false);
                }
            });
            let _ = w.add_event_listener_with_callback("keydown", on_key.as_ref().unchecked_ref());
            on_key.forget();
        }
    });

    view! {
        {move || match state.route.get() {
            Route::Landing => view! {
                <PublicLayout state=state>
                    <LandingPage state=state />
                </PublicLayout>
            }.into_any(),
            Route::Projects => view! {
                <PublicLayout state=state>
                    <ProjectsPage state=state />
                </PublicLayout>
            }.into_any(),
            Route::Studio { project_id: _, tab, override_char } => {
                let active_tab = Signal::derive(move || match state.route.get() {
                    Route::Studio { tab, .. } => tab,
                    _ => StudioTab::Overview,
                });
                view! {
                    <AtelierLayout state=state active_tab=active_tab>
                        {match tab {
                            StudioTab::Overview => view! { <StudioOverviewPage state=state /> }.into_any(),
                            StudioTab::Sentence => view! { <SentenceWorkspacePage state=state /> }.into_any(),
                            StudioTab::Glyphs => view! { <GlyphWorkshopPage state=state initial_override=override_char /> }.into_any(),
                            StudioTab::Playground => view! { <PlaygroundPage state=state /> }.into_any(),
                            StudioTab::Scan => view! { <PaperScannerPage state=state /> }.into_any(),
                            StudioTab::Export => view! { <ExportPage state=state /> }.into_any(),
                        }}
                    </AtelierLayout>
                }.into_any()
            }
        }}

        <NewProjectModal state=state />
        <CommandPalette state=state />

        {move || state.toast.get().map(|msg| view! {
            <div class="toast">"✓ " {msg}</div>
        })}
    }
}
