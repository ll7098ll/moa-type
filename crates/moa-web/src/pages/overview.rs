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
                    <span class="badge badge-teal">"서버 미저장 · 내 브라우저 전용"</span>
                    <h1 class="font-display" style="font-size:28px;margin:10px 0 4px;">
                        {move || state.active_project().family_name_ko}
                        <span class="font-mono" style="font-size:14px;color:#94A3B8;margin-left:10px;">
                            {move || state.active_project().family_name_en}
                        </span>
                    </h1>
                    <p style="font-size:13px;color:#CBD5E1;margin:0;">
                        "작성한 손글씨와 생성된 폰트는 어디 서버에도 저장되지 않고 내 브라우저 안에서만 안전하게 처리됩니다."
                    </p>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-anchor" on:click=move |_| go(StudioTab::Sentence)>
                        "✦ 5줄 문장 작성 시작"
                    </button>
                    <button type="button" class="btn btn-teal" on:click=move |_| go(StudioTab::Export)>
                        "⬇ 폰트 바로 만들기"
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
                    <div class="text-ink-3 font-mono" style="font-size:11px;">"데이터 보관 방식"</div>
                    <div class="font-display text-teal" style="font-size:24px;font-weight:800;margin:8px 0 6px;">"서버 미저장"</div>
                    <div style="font-size:11.5px;color:var(--ink-2);">"내 브라우저 안에서만 보관·제작"</div>
                </div>
            </div>

            <div class="grid-3">
                {[
                    (StudioTab::Sentence, "STEP 01 · 문장 작성실", "골든 5줄 문장 쓰기", "한글 2줄 + 영문·숫자 문장에서 67자소와 내 필체 비율을 자동 추출합니다."),
                    (StudioTab::Glyphs, "STEP 02 · 자소 공방", "Quick 67 · Pro 344 · 덮어쓰기", "필압 캔버스에서 개별 자소나 원하는 한글 음절을 정밀하게 다듬습니다."),
                    (StudioTab::Playground, "STEP 03 · 라이브 시편실", "실시간 폰트 시편 & 스타일 튜너", "굵기·기울기·자간·흔들림을 실시간으로 조절하며 책·포스터 목업을 확인합니다."),
                    (StudioTab::Scan, "ANALOG · 종이 서식 스캔실", "A4 PDF 서식 다운로드 & 스캔", "A4 PDF 서식을 내려받아 종이나 태블릿에 직접 쓰고 올리면 자동으로 글자를 추출합니다."),
                    (StudioTab::Export, "STEP 04 · 폰트 만들기", "설치 가능한 .ttf 파일 다운로드", "상용 2,350자 또는 현대 한글 11,172자 전체 폰트를 만들어 바로 내려받습니다."),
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
