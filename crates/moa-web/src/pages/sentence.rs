use crate::components::drawing_canvas::DrawingCanvas;
use crate::state::{Route, StudioState, StudioTab};
use leptos::prelude::*;
use moa_engine::{
    extract_sentence_jamo, golden_5line_presets, SentenceExtractResult, SentenceItemInput,
    StrokeData,
};
use std::collections::BTreeMap;

#[component]
pub fn SentenceWorkspacePage(state: StudioState) -> impl IntoView {
    let presets = golden_5line_presets();
    let preset_idx = RwSignal::new(0usize);
    let line_idx = RwSignal::new(0usize);
    let char_idx = RwSignal::new(0usize);

    // Store strokes keyed by (line_id, char_position)
    let drafts = RwSignal::new(BTreeMap::<(String, usize), Vec<StrokeData>>::new());
    let active_strokes = RwSignal::new(Vec::<StrokeData>::new());
    let analysis = RwSignal::new(Option::<SentenceExtractResult>::None);

    let current_lines = Memo::new(move |_| {
        let ps = golden_5line_presets();
        ps.get(preset_idx.get())
            .cloned()
            .unwrap_or_else(|| ps[0].clone())
            .lines
    });

    let current_line = Memo::new(move |_| {
        let ls = current_lines.get();
        let idx = line_idx.get().min(ls.len().saturating_sub(1));
        ls[idx].clone()
    });

    let line_chars = Memo::new(move |_| {
        current_line
            .get()
            .text
            .chars()
            .filter(|c| !c.is_whitespace())
            .collect::<Vec<char>>()
    });

    let active_char = Memo::new(move |_| {
        let cs = line_chars.get();
        let idx = char_idx.get().min(cs.len().saturating_sub(1));
        cs.get(idx).copied().unwrap_or('다')
    });

    // Load strokes whenever selected box changes
    Effect::new(move |_| {
        let lid = current_line.get().id;
        let ci = char_idx.get();
        let existing = drafts
            .get_untracked()
            .get(&(lid, ci))
            .cloned()
            .unwrap_or_default();
        active_strokes.set(existing);
    });

    let on_strokes_change = Callback::new(move |new_strokes: Vec<StrokeData>| {
        let lid = current_line.get_untracked().id;
        let ci = char_idx.get_untracked();
        drafts.update(|m| {
            if new_strokes.is_empty() {
                m.remove(&(lid, ci));
            } else {
                m.insert((lid, ci), new_strokes);
            }
        });
    });

    let collect_items = move || -> Vec<SentenceItemInput> {
        let d = drafts.get_untracked();
        let mut items = Vec::new();
        for line in current_lines.get_untracked() {
            let cs: Vec<char> = line.text.chars().filter(|c| !c.is_whitespace()).collect();
            for (i, ch) in cs.into_iter().enumerate() {
                if let Some(st) = d.get(&(line.id.clone(), i)) {
                    if !st.is_empty() {
                        items.push(SentenceItemInput {
                            ch,
                            strokes: st.clone(),
                            roles: Vec::new(),
                        });
                    }
                }
            }
        }
        items
    };

    let run_preview_analysis = move |_| {
        let items = collect_items();
        if items.is_empty() {
            state.flash("먼저 한 글자 이상 손글씨를 작성해 주세요.");
            return;
        }
        let res = extract_sentence_jamo(&items);
        analysis.set(Some(res));
        state.flash("Rust 자소 분리 & Style DNA 분석을 완료했습니다.");
    };

    let run_apply = move |_| {
        let items = collect_items();
        if items.is_empty() {
            state.flash("적용할 손글씨 획이 없습니다.");
            return;
        }
        let res = extract_sentence_jamo(&items);
        let mut batch = Vec::new();
        // Synthesized first, then direct & overrides so direct always wins
        batch.extend(res.synthesized_records.values().cloned());
        batch.extend(res.direct_records.values().cloned());
        batch.extend(res.override_records.values().cloned());
        let saved_n = batch.len();
        state.save_glyphs_batch(batch);
        if res.style_dna.calibrated {
            let dna = res.style_dna.clone();
            state.update_active_meta(|m| m.style_dna = dna);
        }
        analysis.set(Some(res));
        state.flash(format!("총 {saved_n}개의 추출 자소·글자와 Style DNA를 프로젝트에 반영했습니다!"));
    };

    let move_next = move |_| {
        let cs = line_chars.get_untracked();
        let ci = char_idx.get_untracked();
        if ci + 1 < cs.len() {
            char_idx.set(ci + 1);
        } else {
            let ls = current_lines.get_untracked();
            let li = line_idx.get_untracked();
            if li + 1 < ls.len() {
                line_idx.set(li + 1);
                char_idx.set(0);
            }
        }
    };

    let move_prev = move |_| {
        let ci = char_idx.get_untracked();
        if ci > 0 {
            char_idx.set(ci - 1);
        } else {
            let li = line_idx.get_untracked();
            if li > 0 {
                line_idx.set(li - 1);
                char_idx.set(0);
            }
        }
    };

    let preset_titles: Vec<(usize, String)> = presets
        .iter()
        .enumerate()
        .map(|(i, p)| (i, p.title.clone()))
        .collect();

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px;">
                <div>
                    <h1 class="font-display" style="font-size:22px;font-weight:800;margin:0;">"골든 5줄 문장 작성실"</h1>
                    <p style="font-size:12.5px;color:var(--ink-2);margin:4px 0 0;">
                        "자연스러운 문장을 한 글자씩 쓰면 Rust 엔진이 초·중·종성 자소와 Style DNA를 자동 추출해 11,172자로 확장합니다."
                    </p>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <select
                        class="select"
                        style="width:auto;"
                        on:change=move |e| {
                            if let Ok(idx) = event_target_value(&e).parse::<usize>() {
                                preset_idx.set(idx);
                                line_idx.set(0);
                                char_idx.set(0);
                            }
                        }
                    >
                        {preset_titles.into_iter().map(|(i, t)| view! { <option value=i.to_string()>{t}</option> }).collect_view()}
                    </select>
                    <button type="button" class="btn btn-outline" on:click=run_preview_analysis>"자소 분석 미리보기"</button>
                    <button type="button" class="btn btn-brand" on:click=run_apply>"✦ 프로젝트에 일괄 적용"</button>
                </div>
            </div>

            // Line selector pills
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <For
                    each={move || current_lines.get().into_iter().enumerate().collect::<Vec<_>>()}
                    key=|(_, l)| l.id.clone()
                    children=move |(idx, line)| {
                        view! {
                            <button
                                type="button"
                                class=move || if line_idx.get() == idx { "btn btn-primary btn-sm" } else { "btn btn-outline btn-sm" }
                                on:click=move |_| {
                                    line_idx.set(idx);
                                    char_idx.set(0);
                                }
                            >
                                {line.title.clone()}
                            </button>
                        }
                    }
                />
            </div>

            <div class="grid-12" style="align-items:start;">
                // Left: Character Strip & Writing Pad
                <div class="card col-span-7" style="display:flex;flex-direction:column;gap:16px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <div>
                            <span class="badge badge-brand">
                                {move || format!("STEP {}/{}", line_idx.get() + 1, current_lines.get().len())}
                            </span>
                            <span style="font-size:12px;color:var(--ink-2);margin-left:8px;">
                                {move || current_line.get().tip}
                            </span>
                        </div>
                        <span class="font-mono text-ink-3" style="font-size:11.5px;">
                            {move || format!("작성된 칸: {}개", drafts.get().len())}
                        </span>
                    </div>

                    // Character cells strip
                    <div class="glyph-grid">
                        <For
                            each={move || line_chars.get().into_iter().enumerate().collect::<Vec<_>>()}
                            key=move |(i, ch)| format!("{}-{}-{}", current_line.get().id, i, ch)
                            children=move |(i, ch)| {
                                view! {
                                    <button
                                        type="button"
                                        class=move || {
                                            let lid = current_line.get().id;
                                            let done = drafts.get().contains_key(&(lid, i));
                                            let sel = char_idx.get() == i;
                                            format!(
                                                "glyph-tile{}{}",
                                                if sel { " selected" } else { "" },
                                                if done { " done" } else { "" }
                                            )
                                        }
                                        on:click=move |_| char_idx.set(i)
                                    >
                                        <span style="font-size:20px;font-weight:700;">{ch.to_string()}</span>
                                    </button>
                                }
                            }
                        />
                    </div>

                    // Drawing Canvas
                    <div style="max-width:440px;margin:0 auto;width:100%;">
                        <DrawingCanvas
                            guide_char=Signal::derive(move || active_char.get().to_string())
                            strokes=active_strokes
                            on_change=on_strokes_change
                        />
                    </div>

                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <button type="button" class="btn btn-outline" on:click=move_prev>"← 이전 글자"</button>
                        <span class="font-mono" style="font-size:13px;font-weight:700;">
                            {move || format!("'{}' ({}/{})", active_char.get(), char_idx.get() + 1, line_chars.get().len())}
                        </span>
                        <button type="button" class="btn btn-primary" on:click=move_next>"다음 글자 →"</button>
                    </div>
                </div>

                // Right: Live Rust Extraction & Style DNA Report
                <div class="col-span-5" style="display:flex;flex-direction:column;gap:14px;">
                    <div class="card">
                        <h2 style="font-size:15px;margin:0 0 10px;">"Rust 자소 추출 & Style DNA 분석"</h2>
                        {move || match analysis.get() {
                            None => view! {
                                <p style="font-size:12.5px;color:var(--ink-2);line-height:1.65;margin:0;">
                                    "왼쪽 캔버스에 문장의 글자들을 작성한 뒤 "
                                    <strong>"[자소 분석 미리보기]"</strong>
                                    " 또는 "
                                    <strong>"[프로젝트에 일괄 적용]"</strong>
                                    "을 누르면 초·중·종성 분리 결과와 필체 DNA가 이곳에 표시됩니다."
                                </p>
                            }.into_any(),
                            Some(res) => {
                                let cov = res.coverage_summary.clone();
                                let dna = res.style_dna.clone();
                                view! {
                                    <div style="display:flex;flex-direction:column;gap:12px;">
                                        <div class="grid-2" style="gap:10px;">
                                            <div style="padding:12px;border-radius:12px;background:var(--paper);border:1px solid var(--hairline);">
                                                <div class="text-ink-3" style="font-size:11px;">"기본 67자소 확보"</div>
                                                <div class="font-mono text-brand" style="font-size:22px;font-weight:800;">
                                                    {format!("{}/67", cov.covered_total)}
                                                </div>
                                                <div style="font-size:10.5px;color:var(--ink-3);">
                                                    {format!("직접 {} · 자동합성 {}", cov.direct_extracted, cov.auto_synthesized)}
                                                </div>
                                            </div>
                                            <div style="padding:12px;border-radius:12px;background:var(--paper);border:1px solid var(--hairline);">
                                                <div class="text-ink-3" style="font-size:11px;">"문맥 Pro 다중벌"</div>
                                                <div class="font-mono text-teal" style="font-size:22px;font-weight:800;">
                                                    {format!("{}개", cov.pro_contextual_extracted)}
                                                </div>
                                                <div style="font-size:10.5px;color:var(--ink-3);">
                                                    {format!("영문 {} · 숫자 {}", cov.latin_lower + cov.latin_upper, cov.digits)}
                                                </div>
                                            </div>
                                        </div>

                                        <div class="card-dark font-mono" style="padding:14px;font-size:12px;">
                                            <div style="color:#94A3B8;font-size:10.5px;margin-bottom:8px;">"CALIBRATED STYLE DNA"</div>
                                            <div>{format!("• 종횡비(Aspect): {:.2}", dna.aspect_ratio)}</div>
                                            <div>{format!("• 여백 밀도(Fill): {:.0}%", dna.fill_scale * 100.0)}</div>
                                            <div>{format!("• 검출 기울기: {:+.1}°", dna.detected_slant_deg)}</div>
                                            <div>{format!("• 평균 획 굵기: {:.0}u ({}개 샘플)", dna.avg_stroke_size, dna.sample_count)}</div>
                                        </div>

                                        <button
                                            type="button"
                                            class="btn btn-teal"
                                            on:click=move |_| {
                                                let pid = state.active_project_id.get_untracked();
                                                state.navigate(Route::Studio {
                                                    project_id: pid,
                                                    tab: StudioTab::Playground,
                                                    override_char: None,
                                                });
                                            }
                                        >
                                            "◉ 라이브 시편실에서 바로 확인 →"
                                        </button>
                                    </div>
                                }.into_any()
                            }
                        }}
                    </div>

                    <div class="card" style="background:var(--brand-soft);border-color:rgba(37,84,255,0.2);">
                        <div style="font-size:12.5px;font-weight:700;color:var(--brand);margin-bottom:4px;">"💡 빠르게 완성하는 팁"</div>
                        <p style="font-size:12px;color:var(--ink-2);margin:0;line-height:1.6;">
                            "1줄의 핵심 20자만 써도 쌍자음(ㄲ·ㄸ·ㅃ·ㅆ·ㅉ)과 복합모음(ㅐ·ㅔ·ㅘ·ㅝ 등)이 자동 합성됩니다. 남은 자소는 자소 공방에서 [데모 채우기]로 보완할 수도 있습니다."
                        </p>
                    </div>
                </div>
            </div>
        </div>
    }
}
