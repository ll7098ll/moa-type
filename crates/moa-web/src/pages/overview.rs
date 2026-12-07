use crate::state::{Route, StudioState, StudioTab};
use leptos::prelude::*;

#[component]
pub fn StudioOverviewPage(state: StudioState) -> impl IntoView {
    let go = move |tab: StudioTab| {
        let pid = state.active_project_id.get_untracked();
        state.navigate(Route::Studio {
            project_id: pid,
            tab,
            override_char: None,
        });
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:20px;">
            <div class="card-dark" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:18px;">
                <div>
                    <span class="badge badge-brand">"STUDIO OVERVIEW · RUST WASM"</span>
                    <h1 class="font-display" style="font-size:28px;margin:10px 0 4px;">
                        {move || state.active_project().family_name_ko}
                        <span class="font-mono" style="font-size:14px;color:#94A3B8;margin-left:10px;">
                            {move || state.active_project().family_name_en}
                        </span>
                    </h1>
                    <p style="font-size:13px;color:#CBD5E1;margin:0;">
                        "모든 필기, 8벌식 11,172자 조합, TrueType(.ttf) 컴파일이 브라우저 WebAssembly 안에서 100% 로컬 실행됩니다."
                    </p>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-anchor" on:click=move |_| go(StudioTab::Sentence)>
                        "✦ 5줄 문장 작성 시작"
                    </button>
                    <button type="button" class="btn btn-teal" on:click=move |_| go(StudioTab::Export)>
                        "⬇ TTF 바로 빌드"
                    </button>
                </div>
            </div>

            <div class="grid-4">
                <div class="card">
                    <div class="text-ink-3 font-mono" style="font-size:11px;">"기본 67자소 완성도"</div>
                    <div class="font-mono" style="font-size:28px;font-weight:800;margin:6px 0;">
                        {move || format!("{}/67", state.quick_done_count())}
                    </div>
                    <div class="progress-track">
                        <div
                            class="progress-fill"
                            style=move || format!(
                                "width:{}%;background:var(--brand);",
                                (state.quick_done_count() * 100 / 67).min(100)
                            )
                        />
                    </div>
                </div>

                <div class="card">
                    <div class="text-ink-3 font-mono" style="font-size:11px;">"전체 저장 글리프"</div>
                    <div class="font-mono" style="font-size:28px;font-weight:800;margin:6px 0;">
                        {move || state.glyphs.get().len()}
                    </div>
                    <div style="font-size:11.5px;color:var(--ink-2);">"초·중·종성 + ASCII + 개별 덮어쓰기"</div>
                </div>

                <div class="card">
                    <div class="text-ink-3 font-mono" style="font-size:11px;">"Style DNA 종횡비"</div>
                    <div class="font-mono text-brand" style="font-size:28px;font-weight:800;margin:6px 0;">
                        {move || format!("{:.2}", state.active_project().style_dna.aspect_ratio)}
                    </div>
                    <div style="font-size:11.5px;color:var(--ink-2);">
                        {move || format!("기울기 {:+.1}°", state.active_project().style_dna.detected_slant_deg)}
                    </div>
                </div>

                <div class="card">
                    <div class="text-ink-3 font-mono" style="font-size:11px;">"엔진 런타임"</div>
                    <div class="font-mono text-teal" style="font-size:24px;font-weight:800;margin:8px 0 6px;">"Rust WASM"</div>
                    <div style="font-size:11.5px;color:var(--ink-2);">"Zero Server · OS/2 Wansung"</div>
                </div>
            </div>

            <div class="grid-3">
                {[
                    (StudioTab::Sentence, "STEP 01 · 문장 작성실", "골든 5줄 문장 쓰기", "한글 2줄 + 영문·숫자 문장에서 67자소와 Style DNA를 자동 추출합니다."),
                    (StudioTab::Glyphs, "STEP 02 · 자소 공방", "Quick 67 · Pro 344 · 덮어쓰기", "필압 캔버스에서 개별 자소나 원하는 한글 음절을 정밀하게 다듬습니다."),
                    (StudioTab::Playground, "STEP 03 · 라이브 시편실", "실시간 Rust TTF 시편 & 튜너", "굵기·기울기·자간·흔들림을 실시간으로 조절하며 책·포스터 목업을 확인합니다."),
                    (StudioTab::Scan, "ANALOG · 종이 스캔실", "브라우저 4모서리 원근 보정", "종이에 펜으로 쓴 글씨 사진을 올려 Rust 벡터 윤곽선으로 변환합니다."),
                    (StudioTab::Export, "STEP 04 · 빌드 & 검증실", "설치 가능한 .ttf 빌드 & 100점 검증", "KS X 1001(2,350자) 또는 11,172자 전체 TrueType을 컴파일해 즉시 다운로드합니다."),
                ].into_iter().map(|(tab, tag, title, desc)| {
                    view! {
                        <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
                            <div>
                                <span class="badge badge-neutral">{tag}</span>
                                <h3 style="font-size:16px;margin:10px 0 6px;">{title}</h3>
                                <p style="font-size:12.5px;color:var(--ink-2);margin:0;line-height:1.6;">{desc}</p>
                            </div>
                            <button type="button" class="btn btn-outline btn-sm" on:click=move |_| go(tab.clone())>
                                "작업실 열기 →"
                            </button>
                        </div>
                    }
                }).collect_view()}
            </div>
        </div>
    }
}
