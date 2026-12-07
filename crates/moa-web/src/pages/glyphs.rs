use crate::components::drawing_canvas::DrawingCanvas;
use crate::state::StudioState;
use leptos::prelude::*;
use moa_engine::{
    ascii_catalog, pro_jamo_catalog, quick_jamo_catalog, CatalogItem, Contour, GlyphCategory,
    GlyphRecord, StrokeData,
};

#[derive(Clone, Copy, PartialEq, Eq)]
enum NavTab {
    Quick67,
    Pro344,
    Ascii108,
    Override,
}

#[component]
pub fn GlyphWorkshopPage(
    state: StudioState,
    initial_override: Option<String>,
) -> impl IntoView {
    let quick_items = quick_jamo_catalog();
    let pro_items = pro_jamo_catalog();
    let ascii_items = ascii_catalog();

    let nav_tab = RwSignal::new(if initial_override.is_some() {
        NavTab::Override
    } else {
        NavTab::Quick67
    });

    let initial_item = if let Some(ch_str) = initial_override.clone() {
        let ch = ch_str.chars().next().unwrap_or('가');
        CatalogItem {
            key: format!("char:{ch}"),
            label: ch.to_string(),
            category: GlyphCategory::HangulOverride,
            index: None,
            variant: None,
            hint: format!("개별 글자 덮어쓰기 (U+{:04X})", ch as u32),
        }
    } else {
        quick_items[0].clone()
    };

    let selected = RwSignal::new(initial_item);
    let override_input = RwSignal::new(initial_override.unwrap_or_else(|| "가".to_string()));
    let strokes = RwSignal::new(Vec::<StrokeData>::new());
    let scan_contours = RwSignal::new(Vec::<Contour>::new());

    // Load glyph strokes when selected item changes
    Effect::new(move |_| {
        let item = selected.get();
        let map = state.glyphs.get();
        if let Some(rec) = map.get(&item.key) {
            strokes.set(rec.strokes.clone());
            scan_contours.set(rec.scan_contours.clone());
        } else {
            strokes.set(Vec::new());
            scan_contours.set(Vec::new());
        }
    });

    let save_current = move |new_strokes: Vec<StrokeData>| {
        let item = selected.get_untracked();
        if new_strokes.is_empty() && scan_contours.get_untracked().is_empty() {
            state.delete_glyph(&item.key);
            return;
        }
        state.save_glyph(GlyphRecord {
            key: item.key,
            label: item.label,
            category: item.category,
            strokes: new_strokes,
            alternates: Vec::new(),
            scan_contours: scan_contours.get_untracked(),
            source: "canvas".into(),
            advance_width: None,
            updated_at: String::new(),
        });
    };

    let on_canvas_change = Callback::new(move |st: Vec<StrokeData>| {
        save_current(st);
    });

    let open_override_char = move |_| {
        let txt = override_input.get_untracked();
        if let Some(ch) = txt.trim().chars().next() {
            selected.set(CatalogItem {
                key: format!("char:{ch}"),
                label: ch.to_string(),
                category: GlyphCategory::HangulOverride,
                index: None,
                variant: None,
                hint: format!("개별 글자 덮어쓰기 (U+{:04X})", ch as u32),
            });
        }
    };

    let active_list = Memo::new(move |_| match nav_tab.get() {
        NavTab::Quick67 => quick_items.clone(),
        NavTab::Pro344 => pro_items.clone(),
        NavTab::Ascii108 => ascii_items.clone(),
        NavTab::Override => state
            .glyphs
            .get()
            .values()
            .filter(|g| g.category == GlyphCategory::HangulOverride)
            .map(|g| CatalogItem {
                key: g.key.clone(),
                label: g.label.clone(),
                category: GlyphCategory::HangulOverride,
                index: None,
                variant: None,
                hint: "직접 덮어쓴 개별 한글 글자".into(),
            })
            .collect(),
    });

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px;">
                <div>
                    <h1 class="font-display" style="font-size:22px;font-weight:800;margin:0;">"자소 · 개별 글자 공방"</h1>
                    <p style="font-size:12.5px;color:var(--ink-2);margin:4px 0 0;">
                        "획을 그리는 즉시 자동 저장되며, 8벌식 조합 엔진이 11,172자 전체에 즉시 반영합니다."
                    </p>
                </div>
                <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    on:click=move |_| { state.seed_missing_demo(); }
                >
                    "✦ 빈 자소 데모 획 채우기"
                </button>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:6px;">
                {[
                    (NavTab::Quick67, "Quick 기본 67자소"),
                    (NavTab::Pro344, "Pro 8벌식 344자소"),
                    (NavTab::Ascii108, "영문·숫자·기호 108자"),
                    (NavTab::Override, "개별 글자 덮어쓰기"),
                ].into_iter().map(|(tab, label)| {
                    view! {
                        <button
                            type="button"
                            class=move || if nav_tab.get() == tab { "btn btn-primary btn-sm" } else { "btn btn-outline btn-sm" }
                            on:click=move |_| nav_tab.set(tab)
                        >
                            {label}
                        </button>
                    }
                }).collect_view()}
            </div>

            <div class="grid-12" style="align-items:start;">
                // Left: Catalog Grid
                <div class="card col-span-6" style="display:flex;flex-direction:column;gap:14px;">
                    <Show when=move || nav_tab.get() == NavTab::Override>
                        <div style="display:flex;gap:8px;">
                            <input
                                class="input"
                                placeholder="덮어쓸 한글 한 글자 입력 (예: 뙇, 꿈, 강)"
                                prop:value=move || override_input.get()
                                on:input=move |e| override_input.set(event_target_value(&e))
                            />
                            <button type="button" class="btn btn-brand" on:click=open_override_char>"열기"</button>
                        </div>
                    </Show>

                    <div class="glyph-grid" style="max-height:540px;overflow-y:auto;padding-right:4px;">
                        <For
                            each=move || active_list.get()
                            key=|it| it.key.clone()
                            children=move |item| {
                                let key_chk = item.key.clone();
                                let item_click = item.clone();
                                view! {
                                    <button
                                        type="button"
                                        class=move || {
                                            let is_sel = selected.get().key == key_chk;
                                            let is_done = state.glyphs.get().contains_key(&key_chk);
                                            format!(
                                                "glyph-tile{}{}",
                                                if is_sel { " selected" } else { "" },
                                                if is_done { " done" } else { "" }
                                            )
                                        }
                                        title=item.hint.clone()
                                        on:click=move |_| selected.set(item_click.clone())
                                    >
                                        <span style="font-size:19px;font-weight:700;">{item.label.clone()}</span>
                                        {item.variant.as_ref().filter(|v| *v != "base").map(|v| view! {
                                            <span class="font-mono text-ink-3" style="font-size:9px;">{v.clone()}</span>
                                        })}
                                    </button>
                                }
                            }
                        />
                    </div>
                </div>

                // Right: Focused Drawing Canvas
                <div class="card col-span-6" style="display:flex;flex-direction:column;gap:14px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                        <div>
                            <div style="display:flex;align-items:center;gap:8px;">
                                <span class="font-display" style="font-size:26px;font-weight:800;">
                                    {move || selected.get().label}
                                </span>
                                <span class="badge badge-neutral">{move || selected.get().key}</span>
                            </div>
                            <div style="font-size:12px;color:var(--ink-2);margin-top:2px;">
                                {move || selected.get().hint}
                            </div>
                        </div>
                        <button
                            type="button"
                            class="btn btn-danger btn-sm"
                            on:click=move |_| {
                                let k = selected.get_untracked().key;
                                state.delete_glyph(&k);
                                strokes.set(Vec::new());
                                scan_contours.set(Vec::new());
                                state.flash("글리프를 초기화했습니다.");
                            }
                        >
                            "글리프 삭제"
                        </button>
                    </div>

                    <div style="max-width:460px;margin:0 auto;width:100%;">
                        <DrawingCanvas
                            guide_char=Signal::derive(move || selected.get().label)
                            strokes=strokes
                            scan_contours=Signal::derive(move || scan_contours.get())
                            on_change=on_canvas_change
                        />
                    </div>
                </div>
            </div>
        </div>
    }
}
