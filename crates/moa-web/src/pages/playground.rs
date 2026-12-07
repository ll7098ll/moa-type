use crate::state::{load_dynamic_ttf_font, now_ms, Route, StudioState, StudioTab};
use leptos::prelude::*;
use moa_engine::{compile_preview_ttf, StyleSettings};

#[derive(Clone, Copy, PartialEq, Eq)]
enum SpecimenMode {
    Free,
    Waterfall,
    InUse,
}

const PANGRAMS: [&str; 4] = [
    "다람쥐 헌 쳇바퀴에 타고파\n내 손글씨로 만든 한글 폰트 2026!",
    "키스의 고유조건은 입술끼리 만나야 하고\n특별한 기술은 필요치 않다.",
    "가각강 고곰공 과광 궭뙇 맑넓닭삶 힣꿈빵",
    "Hello MOA Type Rust WASM!\n가나다라마바사 0123456789",
];

#[component]
pub fn PlaygroundPage(state: StudioState) -> impl IntoView {
    let mode = RwSignal::new(SpecimenMode::Free);
    let text = RwSignal::new(PANGRAMS[0].to_string());
    let font_size = RwSignal::new(42u32);
    let dark_paper = RwSignal::new(false);
    let font_family = RwSignal::new(String::from("var(--font-serif)"));
    let latency_ms = RwSignal::new(Option::<u64>::None);
    let seq = RwSignal::new(0u64);

    // Live Rust WASM Subset TrueType compilation whenever text, style, or glyphs change!
    Effect::new(move |_| {
        let base_txt = text.get();
        let style = state.style.get();
        let _rev = state.revision.get();
        let m = mode.get();
        let compile_text = if m == SpecimenMode::InUse {
            format!(
                "{base_txt}\n계절이 지나가는 하늘에는 가을로 가득 차 있습니다. 오늘의 손글씨가 한 권의 책과 포스터가 됩니다. 2026 MOA Type 전시회"
            )
        } else {
            base_txt
        };
        if compile_text.trim().is_empty() {
            return;
        }

        let meta = state.active_project();
        let glyphs = state.glyphs.get();
        let t0 = now_ms();
        let bytes = compile_preview_ttf(&meta, &glyphs, &compile_text, &style);
        let ms = (now_ms() - t0).max(1.0).round() as u64;

        let n = seq.get_untracked() + 1;
        seq.set(n);
        let fam = format!("MoaPlayWasm_{n}");
        load_dynamic_ttf_font(bytes, fam, move |loaded| {
            font_family.set(format!("'{loaded}', sans-serif"));
            latency_ms.set(Some(ms));
        });
    });

    let jump_override = move |ch: char| {
        let pid = state.active_project_id.get_untracked();
        state.navigate(Route::Studio {
            project_id: pid,
            tab: StudioTab::Glyphs,
            override_char: Some(ch.to_string()),
        });
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
                <div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <h1 class="font-display" style="font-size:22px;font-weight:800;margin:0;">"라이브 시편실 & 스타일 튜너"</h1>
                        {move || latency_ms.get().map(|ms| view! {
                            <span class="badge badge-teal">{format!("Rust TTF {ms}ms")}</span>
                        })}
                    </div>
                    <p style="font-size:12.5px;color:var(--ink-2);margin:4px 0 0;">
                        "슬라이더를 움직일 때마다 브라우저 안에서 Rust 엔진이 진짜 TrueType을 재컴파일해 렌더링합니다."
                    </p>
                </div>

                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    {[
                        (SpecimenMode::Free, "자유 입력"),
                        (SpecimenMode::Waterfall, "워터폴 (16~72px)"),
                        (SpecimenMode::InUse, "실사용 목업"),
                    ].into_iter().map(|(m, lbl)| {
                        view! {
                            <button
                                type="button"
                                class=move || if mode.get() == m { "btn btn-primary btn-sm" } else { "btn btn-outline btn-sm" }
                                on:click=move |_| mode.set(m)
                            >
                                {lbl}
                            </button>
                        }
                    }).collect_view()}
                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        on:click=move |_| dark_paper.update(|d| *d = !*d)
                    >
                        {move || if dark_paper.get() { "☀ 밝은 종이" } else { "☾ 먹지 모드" }}
                    </button>
                </div>
            </div>

            <div class="grid-12" style="align-items:start;">
                // Left: Specimen Viewport
                <div class="col-span-8" style="display:flex;flex-direction:column;gap:14px;">
                    <div
                        class=move || if dark_paper.get() { "card-dark" } else { "card paper-grid" }
                        style="min-height:340px;"
                    >
                        {move || match mode.get() {
                            SpecimenMode::Free => view! {
                                <div style="display:flex;flex-direction:column;gap:14px;">
                                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                        {PANGRAMS.iter().enumerate().map(|(i, p)| {
                                            let s = (*p).to_string();
                                            view! {
                                                <button type="button" class="btn btn-outline btn-sm" on:click=move |_| text.set(s.clone())>
                                                    {format!("예문 #{}", i + 1)}
                                                </button>
                                            }
                                        }).collect_view()}
                                    </div>
                                    <textarea
                                        rows="5"
                                        prop:value=move || text.get()
                                        on:input=move |e| text.set(event_target_value(&e))
                                        style=move || format!(
                                            "width:100%;background:transparent;border:none;outline:none;resize:vertical;color:inherit;font-size:{}px;line-height:{};font-family:{};",
                                            font_size.get(),
                                            state.style.get().line_height,
                                            font_family.get()
                                        )
                                    />
                                </div>
                            }.into_any(),
                            SpecimenMode::Waterfall => view! {
                                <div style="display:flex;flex-direction:column;gap:14px;">
                                    {[16u32, 22, 30, 42, 56, 72].into_iter().map(|sz| {
                                        view! {
                                            <div style="border-bottom:1px solid rgba(128,128,128,0.18);padding-bottom:10px;">
                                                <div class="font-mono" style="font-size:10px;opacity:0.6;margin-bottom:4px;">{format!("{sz}px")}</div>
                                                <div style=move || format!(
                                                    "font-size:{sz}px;line-height:1.3;font-family:{};overflow-wrap:anywhere;",
                                                    font_family.get()
                                                )>
                                                    {move || text.get().lines().next().unwrap_or("다람쥐 헌 쳇바퀴에 타고파").to_string()}
                                                </div>
                                            </div>
                                        }
                                    }).collect_view()}
                                </div>
                            }.into_any(),
                            SpecimenMode::InUse => view! {
                                <div class="grid-2" style="gap:16px;">
                                    <div style="padding:24px;border-radius:14px;background:#FAF7F2;color:#1C1917;border:1px solid #E7E5E4;">
                                        <div class="font-mono" style="font-size:10px;color:#78716C;margin-bottom:12px;">"BOOK SPREAD · 22px"</div>
                                        <div style=move || format!("font-size:22px;line-height:1.75;font-family:{};", font_family.get())>
                                            "계절이 지나가는 하늘에는 가을로 가득 차 있습니다. 오늘의 손글씨가 한 권의 책과 포스터가 됩니다."
                                        </div>
                                    </div>
                                    <div style="padding:24px;border-radius:14px;background:#0B0D12;color:#F8FAFC;border:1px solid rgba(255,255,255,0.12);display:flex;flex-direction:column;justify-content:space-between;">
                                        <span class="badge badge-anchor" style="align-self:flex-start;">"EXHIBITION POSTER"</span>
                                        <div style=move || format!("font-size:44px;line-height:1.25;margin:18px 0;font-family:{};", font_family.get())>
                                            "2026 MOA Type 전시회"
                                        </div>
                                        <div class="font-mono" style="font-size:11px;color:#94A3B8;">"CAST IN PURE RUST WEBASSEMBLY"</div>
                                    </div>
                                </div>
                            }.into_any(),
                        }}
                    </div>

                    // Click-to-override character pills
                    <div class="card">
                        <div style="font-size:12px;font-weight:700;margin-bottom:8px;">
                            "어색한 글자 클릭 → 개별 덮어쓰기(Override) 공방으로 즉시 이동"
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;">
                            {move || {
                                let mut seen = std::collections::BTreeSet::new();
                                text.get()
                                    .chars()
                                    .filter(|c| !c.is_whitespace() && seen.insert(*c))
                                    .take(40)
                                    .map(|ch| {
                                        view! {
                                            <button
                                                type="button"
                                                class="btn btn-outline btn-sm"
                                                style=move || format!("font-size:17px;font-family:{};", font_family.get())
                                                on:click=move |_| jump_override(ch)
                                            >
                                                {ch.to_string()}
                                            </button>
                                        }
                                    })
                                    .collect_view()
                            }}
                        </div>
                    </div>
                </div>

                // Right: Parametric Style Tuner
                <div class="card col-span-4" style="display:flex;flex-direction:column;gap:14px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <h2 style="font-size:15px;margin:0;">"실시간 스타일 튜너"</h2>
                        <button
                            type="button"
                            class="btn btn-ghost btn-sm"
                            on:click=move |_| {
                                state.style.set(StyleSettings::default());
                                state.update_active_meta(|m| m.style = StyleSettings::default());
                            }
                        >
                            "초기화"
                        </button>
                    </div>

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span>"미리보기 크기"</span>
                            <span class="font-mono">{move || format!("{}px", font_size.get())}</span>
                        </div>
                        <input type="range" min="18" max="84" class="range"
                            prop:value=move || font_size.get().to_string()
                            on:input={move |e| {
                                if let Ok(v) = event_target_value(&e).parse::<u32>() {
                                    font_size.set(v);
                                }
                            }}
                        />
                    </label>

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span>"획 굵기 (Weight)"</span>
                            <span class="font-mono">{move || format!("{:+.0}", state.style.get().stroke_weight)}</span>
                        </div>
                        <input type="range" min="-14" max="24" class="range"
                            prop:value=move || state.style.get().stroke_weight.to_string()
                            on:input={move |e| {
                                if let Ok(v) = event_target_value(&e).parse::<f64>() {
                                    state.style.update(|s| s.stroke_weight = v);
                                }
                            }}
                        />
                    </label>

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span>"기울기 (Slant)"</span>
                            <span class="font-mono">{move || format!("{:+.0}°", state.style.get().slant_deg)}</span>
                        </div>
                        <input type="range" min="-15" max="15" class="range"
                            prop:value=move || state.style.get().slant_deg.to_string()
                            on:input={move |e| {
                                if let Ok(v) = event_target_value(&e).parse::<f64>() {
                                    state.style.update(|s| s.slant_deg = v);
                                }
                            }}
                        />
                    </label>

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span>"자간 (Tracking)"</span>
                            <span class="font-mono">{move || format!("{:+.0}", state.style.get().tracking)}</span>
                        </div>
                        <input type="range" min="-120" max="180" class="range"
                            prop:value=move || state.style.get().tracking.to_string()
                            on:input={move |e| {
                                if let Ok(v) = event_target_value(&e).parse::<f64>() {
                                    state.style.update(|s| s.tracking = v);
                                }
                            }}
                        />
                    </label>

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span>"자소 크기 (Jamo Scale)"</span>
                            <span class="font-mono">{move || format!("{:.2}x", state.style.get().jamo_scale)}</span>
                        </div>
                        <input type="range" min="0.75" max="1.20" step="0.02" class="range"
                            prop:value=move || state.style.get().jamo_scale.to_string()
                            on:input={move |e| {
                                if let Ok(v) = event_target_value(&e).parse::<f64>() {
                                    state.style.update(|s| s.jamo_scale = v);
                                }
                            }}
                        />
                    </label>

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span>"손글씨 자연 흔들림 (Jitter)"</span>
                            <span class="font-mono">{move || format!("{:.0}", state.style.get().jitter)}</span>
                        </div>
                        <input type="range" min="0" max="18" class="range"
                            prop:value=move || state.style.get().jitter.to_string()
                            on:input={move |e| {
                                if let Ok(v) = event_target_value(&e).parse::<f64>() {
                                    state.style.update(|s| s.jitter = v);
                                }
                            }}
                        />
                    </label>

                    <div style="border-top:1px solid var(--hairline);padding-top:12px;display:flex;flex-direction:column;gap:8px;font-size:12.5px;">
                        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                            <input type="checkbox"
                                prop:checked=move || state.style.get().use_style_dna
                                on:change=move |e| state.style.update(|s| s.use_style_dna = event_target_checked(&e))
                            />
                            <span>"Style DNA 필체 비율 적용"</span>
                        </label>
                        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                            <input type="checkbox"
                                prop:checked=move || state.style.get().proportional_hangul
                                on:change=move |e| state.style.update(|s| s.proportional_hangul = event_target_checked(&e))
                            />
                            <span>"한글 비례폭(Proportional) 적용"</span>
                        </label>
                        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                            <input type="checkbox"
                                prop:checked=move || state.style.get().auto_kerning
                                on:change=move |e| state.style.update(|s| s.auto_kerning = event_target_checked(&e))
                            />
                            <span>"자동 커닝(kern) 테이블 활성화"</span>
                        </label>
                    </div>

                    <button
                        type="button"
                        class="btn btn-brand"
                        on:click=move |_| {
                            let s = state.style.get_untracked();
                            state.update_active_meta(|m| m.style = s);
                            state.flash("현재 스타일 튜닝 설정을 프로젝트에 저장했습니다.");
                        }
                    >
                        "스타일 설정 저장"
                    </button>
                </div>
            </div>
        </div>
    }
}
