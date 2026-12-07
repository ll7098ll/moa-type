use crate::state::{load_dynamic_ttf_font, now_ms, Route, StudioState, StudioTab};
use leptos::prelude::*;
use moa_engine::{compile_preview_ttf, StyleSettings};

const HERO_SAMPLES: [&str; 3] = [
    "다람쥐 헌 쳇바퀴에 타고파\n오늘의 손글씨가 내일의 활자가 됩니다.",
    "계절이 지나가는 하늘에는\n가을로 가득 차 있습니다.",
    "Hello MOA Type Rust 2026!\n한글 11,172자 브라우저 즉시 주조",
];

#[component]
pub fn LandingPage(state: StudioState) -> impl IntoView {
    let hero_text = RwSignal::new(HERO_SAMPLES[0].to_string());
    let hero_weight = RwSignal::new(0.0f64);
    let hero_slant = RwSignal::new(0.0f64);
    let hero_dark = RwSignal::new(false);
    let hero_font = RwSignal::new(String::from("var(--font-serif)"));
    let hero_ms = RwSignal::new(Option::<u64>::None);
    let calt_on = RwSignal::new(true);
    let seq = RwSignal::new(0u64);

    // Real-time Rust WASM TrueType subset compiler for Hero Specimen!
    Effect::new(move |_| {
        let text = hero_text.get();
        let weight = hero_weight.get();
        let slant = hero_slant.get();
        let _rev = state.revision.get();
        if text.trim().is_empty() {
            return;
        }
        let meta = state.active_project();
        let glyphs = state.glyphs.get();
        let mut style = StyleSettings {
            stroke_weight: weight,
            slant_deg: slant,
            ..meta.style.clone()
        };
        style.use_style_dna = true;

        let t0 = now_ms();
        let bytes = compile_preview_ttf(&meta, &glyphs, &text, &style);
        let elapsed = (now_ms() - t0).max(1.0).round() as u64;
        let next_seq = seq.get_untracked() + 1;
        seq.set(next_seq);
        let fam = format!("MoaHeroWasm_{next_seq}");
        load_dynamic_ttf_font(bytes, fam, move |loaded| {
            hero_font.set(format!("'{loaded}', var(--font-serif)"));
            hero_ms.set(Some(elapsed));
        });
    });

    let enter_studio = move |tab: StudioTab| {
        let pid = state.active_project_id.get_untracked();
        state.navigate(Route::Studio {
            project_id: pid,
            tab,
            override_char: None,
        });
    };

    view! {
        <div>
            // 1. Split Editorial Hero
            <section class="hero-section">
                <div class="container hero-grid">
                    <div>
                        <span class="badge badge-neutral" style="padding:5px 12px;">
                            <span style="width:7px;height:7px;border-radius:999px;background:var(--anchor);display:inline-block;" />
                            "MOA TYPE · 100% RUST WEBASSEMBLY FOUNDRY · v3.0"
                        </span>

                        <h1 class="hero-title">
                            "몇 줄의 획을 모아,"
                            <br />
                            <span class="text-brand">"11,172자"</span>
                            "의 활자를 짓다."
                        </h1>

                        <p style="font-size:15px;color:var(--ink-2);line-height:1.7;max-width:520px;margin:0 0 24px;">
                            "서버도, 설치도, 유료 구독도 필요 없습니다. 브라우저 안에서 순수 Rust WebAssembly 엔진이 내 손글씨를 분석해 "
                            <strong style="color:var(--ink);">"Windows·macOS·아래아한글 호환 TrueType(.ttf)"</strong>
                            " 폰트로 즉시 컴파일합니다."
                        </p>

                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
                            <button
                                type="button"
                                class="btn btn-primary btn-lg"
                                on:click=move |_| enter_studio(StudioTab::Sentence)
                            >
                                "스튜디오 바로 시작하기 →"
                            </button>
                            <button
                                type="button"
                                class="btn btn-outline btn-lg"
                                on:click=move |_| state.navigate(Route::Projects)
                            >
                                "서체 서재 보기"
                            </button>
                            <button
                                type="button"
                                class="btn btn-ghost"
                                on:click=move |_| enter_studio(StudioTab::Export)
                            >
                                "바로 TTF 빌드 체험"
                            </button>
                        </div>

                        <div class="metrics-row">
                            <div>
                                <div class="metric-val">"11,172"</div>
                                <div class="metric-lbl">"현대 한글 전 음절"</div>
                            </div>
                            <div>
                                <div class="metric-val text-brand">
                                    {move || hero_ms.get().map(|m| format!("{m}ms")).unwrap_or_else(|| "<20ms".into())}
                                </div>
                                <div class="metric-lbl">"Rust WASM 실시간 시편"</div>
                            </div>
                            <div>
                                <div class="metric-val text-teal">"100%"</div>
                                <div class="metric-lbl">"브라우저 로컬 · 무료"</div>
                            </div>
                        </div>
                    </div>

                    // Right: Live Interactive Rust WASM Specimen Playground
                    <div class="specimen-window">
                        <div class="specimen-bar">
                            <div style="display:flex;align-items:center;gap:10px;">
                                <div class="dots">
                                    <span class="dot" style="background:var(--anchor);" />
                                    <span class="dot" style="background:var(--ochre);" />
                                    <span class="dot" style="background:var(--teal);" />
                                </div>
                                <span class="font-mono" style="font-size:11px;color:var(--ink-2);">
                                    {move || format!("LIVE RUST TTF · {}", state.active_project().family_name_ko)}
                                </span>
                            </div>
                            <div style="display:flex;align-items:center;gap:8px;">
                                {move || hero_ms.get().map(|ms| view! {
                                    <span class="badge badge-teal">{format!("WASM {ms}ms")}</span>
                                })}
                                <button
                                    type="button"
                                    class="btn btn-outline btn-sm"
                                    on:click=move |_| hero_dark.update(|d| *d = !*d)
                                >
                                    {move || if hero_dark.get() { "☀ 밝게" } else { "☾ 어둡게" }}
                                </button>
                            </div>
                        </div>

                        <div
                            class=move || if hero_dark.get() { "" } else { "paper-grid" }
                            style=move || {
                                if hero_dark.get() {
                                    "padding:24px;background:var(--obsidian);color:#F4F5F8;transition:all 0.2s;"
                                } else {
                                    "padding:24px;color:var(--ink);transition:all 0.2s;"
                                }
                            }
                        >
                            <div class="font-mono" style="display:flex;justify-content:space-between;font-size:10.5px;opacity:0.65;margin-bottom:10px;">
                                <span>"직접 문장을 입력하면 Rust WASM이 실시간 TrueType을 빌드합니다"</span>
                                <span>"34px / 1.45"</span>
                            </div>
                            <textarea
                                rows="3"
                                prop:value=move || hero_text.get()
                                on:input=move |ev| hero_text.set(event_target_value(&ev))
                                style=move || format!(
                                    "width:100%;background:transparent;border:none;outline:none;resize:none;color:inherit;font-size:34px;line-height:1.45;font-family:{};",
                                    hero_font.get()
                                )
                            />
                            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;">
                                {HERO_SAMPLES.iter().enumerate().map(|(i, sample)| {
                                    let txt = (*sample).to_string();
                                    view! {
                                        <button
                                            type="button"
                                            class="btn btn-outline btn-sm"
                                            on:click=move |_| hero_text.set(txt.clone())
                                        >
                                            {format!("예문 #{}", i + 1)}
                                        </button>
                                    }
                                }).collect_view()}
                            </div>
                        </div>

                        <div style="padding:14px 18px;border-top:1px solid var(--hairline);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;font-size:12px;">
                            <label style="display:flex;align-items:center;gap:8px;color:var(--ink-2);">
                                <span style="font-weight:700;">"획 굵기"</span>
                                <input
                                    type="range" min="-10" max="20" class="range" style="width:92px;"
                                    prop:value=move || hero_weight.get().to_string()
                                    on:input={move |e| {
                                        if let Ok(v) = event_target_value(&e).parse::<f64>() {
                                            hero_weight.set(v);
                                        }
                                    }}
                                />
                                <span class="font-mono" style="width:28px;">{move || format!("{:+.0}", hero_weight.get())}</span>
                            </label>
                            <label style="display:flex;align-items:center;gap:8px;color:var(--ink-2);">
                                <span style="font-weight:700;">"기울기"</span>
                                <input
                                    type="range" min="-12" max="12" class="range" style="width:92px;"
                                    prop:value=move || hero_slant.get().to_string()
                                    on:input={move |e| {
                                        if let Ok(v) = event_target_value(&e).parse::<f64>() {
                                            hero_slant.set(v);
                                        }
                                    }}
                                />
                                <span class="font-mono" style="width:30px;">{move || format!("{:.0}°", hero_slant.get())}</span>
                            </label>
                            <button
                                type="button"
                                class="btn btn-ghost btn-sm text-brand"
                                on:click=move |_| enter_studio(StudioTab::Playground)
                            >
                                "시편실 전체 열기 →"
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            // 2. 3 Input Channels
            <section class="container" style="padding:56px 20px;">
                <div style="margin-bottom:28px;">
                    <span class="font-mono text-anchor" style="font-size:11px;font-weight:700;letter-spacing:0.08em;">"01 · INPUT CHANNELS"</span>
                    <h2 class="font-display" style="font-size:28px;font-weight:800;margin:6px 0 0;">"내 손에 가장 편한 방식으로 시작하세요"</h2>
                </div>

                <div class="grid-3">
                    <div class="card-dark" style="display:flex;flex-direction:column;justify-content:space-between;gap:20px;">
                        <div>
                            <span class="badge badge-anchor">"RECOMMENDED · 3~5분"</span>
                            <h3 class="font-display" style="font-size:20px;margin:14px 0 8px;">"골든 5줄 문장 쓰기"</h3>
                            <p style="font-size:13px;color:#CBD5E1;line-height:1.65;margin:0;">
                                "자연스러운 5줄 문장을 쓰면 Rust 엔진이 초·중·종성 자소 분리, 67자소 파생 합성, 영문·숫자, 그리고 내 필체의 Style DNA까지 한 번에 추출합니다."
                            </p>
                        </div>
                        <button type="button" class="btn btn-outline" on:click=move |_| enter_studio(StudioTab::Sentence)>
                            "문장 작성실 열기 →"
                        </button>
                    </div>

                    <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:20px;">
                        <div>
                            <span class="badge badge-neutral">"PRECISION · 67 / 344 / 덮어쓰기"</span>
                            <h3 class="font-display" style="font-size:20px;margin:14px 0 8px;">"자소·개별 글자 공방"</h3>
                            <p style="font-size:13px;color:var(--ink-2);line-height:1.65;margin:0;">
                                "마우스·Apple Pencil·S-Pen 필압 캔버스에서 기본 67자소, 문맥별 8벌식 344자소, 그리고 특정 한글 음절 덮어쓰기를 정교하게 다듬습니다."
                            </p>
                        </div>
                        <button type="button" class="btn btn-outline" on:click=move |_| enter_studio(StudioTab::Glyphs)>
                            "자소 공방 열기 →"
                        </button>
                    </div>

                    <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:20px;">
                        <div>
                            <span class="badge badge-brand">"RUST VISION · 4모서리 보정"</span>
                            <h3 class="font-display" style="font-size:20px;margin:14px 0 8px;">"브라우저 종이 스캔실"</h3>
                            <p style="font-size:13px;color:var(--ink-2);line-height:1.65;margin:0;">
                                "종이에 펜으로 쓴 글씨 사진을 올리고 4모서리를 찍으면 Rust 3×3 Homography 원근 보정과 자동 윤곽선 벡터화가 브라우저 안에서 즉시 완료됩니다."
                            </p>
                        </div>
                        <button type="button" class="btn btn-outline" on:click=move |_| enter_studio(StudioTab::Scan)>
                            "종이 스캔실 열기 →"
                        </button>
                    </div>
                </div>
            </section>

            // 3. Bento Technology Showcase
            <section class="container" style="padding:12px 20px 64px;">
                <div style="margin-bottom:24px;">
                    <span class="font-mono text-brand" style="font-size:11px;font-weight:700;letter-spacing:0.08em;">"02 · PURE RUST FOUNDRY ENGINE"</span>
                    <h2 class="font-display" style="font-size:28px;font-weight:800;margin:6px 0 0;">"설치 없이 브라우저에서 주조하는 네이티브급 한글 폰트"</h2>
                </div>

                <div class="grid-12">
                    <div class="card col-span-7" style="display:flex;flex-direction:column;justify-content:space-between;gap:18px;">
                        <div>
                            <span class="badge badge-ochre">"PERSONAL STYLE DNA"</span>
                            <h3 style="font-size:18px;margin:12px 0 6px;">"글자 종횡비, 여백 밀도, 획 기울기까지 자동 계측"</h3>
                            <p style="font-size:13px;color:var(--ink-2);margin:0;line-height:1.65;">
                                "사람마다 글씨가 세로로 길쭉하거나 살짝 기울어진 고유한 리듬이 있습니다. 문장에서 계측한 Style DNA를 11,172자 전체에 일관되게 반영합니다."
                            </p>
                        </div>
                        <div class="card-dark grid-3 font-mono" style="padding:16px;">
                            <div>
                                <div style="font-size:10px;color:#94A3B8;">"종횡비 (Aspect)"</div>
                                <div style="font-size:18px;font-weight:800;margin-top:2px;">"0.96 " <span class="text-anchor" style="font-size:10px;">"장체형"</span></div>
                            </div>
                            <div>
                                <div style="font-size:10px;color:#94A3B8;">"가로획 기울기"</div>
                                <div style="font-size:18px;font-weight:800;margin-top:2px;">"+1.8°"</div>
                            </div>
                            <div>
                                <div style="font-size:10px;color:#94A3B8;">"Composite 11,172"</div>
                                <div style="font-size:18px;font-weight:800;margin-top:2px;color:#2DD4BF;">"~644 KB"</div>
                            </div>
                        </div>
                    </div>

                    <div class="card col-span-5" style="display:flex;flex-direction:column;justify-content:space-between;gap:16px;">
                        <div>
                            <div style="display:flex;justify-content:space-between;align-items:center;">
                                <span class="badge badge-teal">"NATURAL JITTER & CALT"</span>
                                <button
                                    type="button"
                                    class=move || if calt_on.get() { "btn btn-primary btn-sm" } else { "btn btn-outline btn-sm" }
                                    on:click=move |_| calt_on.update(|v| *v = !*v)
                                >
                                    {move || if calt_on.get() { "변형 ON" } else { "변형 OFF" }}
                                </button>
                            </div>
                            <h3 style="font-size:18px;margin:12px 0 6px;">"반복 글자 자연 변형 & TrueType 컴파일"</h3>
                            <p style="font-size:13px;color:var(--ink-2);margin:0;line-height:1.6;">
                                "OS/2 Korean Wansung 코드페이지, 한/영 UTF-16BE name 테이블, kern 커닝까지 100점 표준 검증을 통과한 진짜 .ttf 파일을 즉시 내려받습니다."
                            </p>
                        </div>
                        <div style="padding:18px;border-radius:14px;background:var(--paper);border:1px solid var(--hairline);display:flex;justify-content:center;gap:6px;font-size:30px;font-weight:800;">
                            {['하', '하', '하', ' ', '꿈', '꿈'].into_iter().enumerate().map(|(i, ch)| {
                                view! {
                                    <span style=move || {
                                        if calt_on.get() && ch != ' ' {
                                            let dy = if i % 2 == 0 { -2 } else { 2 };
                                            let rot = if i % 3 == 0 { -2.2 } else if i % 3 == 1 { 1.8 } else { -0.8 };
                                            format!("display:inline-block;transition:transform 0.25s;transform:translateY({dy}px) rotate({rot}deg);")
                                        } else {
                                            "display:inline-block;transition:transform 0.25s;".to_string()
                                        }
                                    }>
                                        {if ch == ' ' { "\u{00A0}".to_string() } else { ch.to_string() }}
                                    </span>
                                }
                            }).collect_view()}
                        </div>
                    </div>
                </div>
            </section>
        </div>
    }
}
