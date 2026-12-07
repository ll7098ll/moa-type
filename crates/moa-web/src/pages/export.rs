use crate::state::{load_dynamic_ttf_font, now_ms, trigger_download, StudioState};
use leptos::prelude::*;
use moa_engine::{compile_full_ttf, BuildMode, BuildOutput, CharsetPreset, REPRESENTATIVE_30};

#[component]
pub fn ExportPage(state: StudioState) -> impl IntoView {
    let initial = state.active_project();
    let fam_ko = RwSignal::new(initial.family_name_ko);
    let fam_en = RwSignal::new(initial.family_name_en);
    let style_name = RwSignal::new(initial.style_name);
    let author = RwSignal::new(initial.author);
    let version = RwSignal::new(initial.version);
    let license = RwSignal::new(initial.license_text);

    let charset = RwSignal::new(CharsetPreset::Ksx1001);
    let build_mode = RwSignal::new(BuildMode::Composite);
    let build_out = RwSignal::new(Option::<BuildOutput>::None);
    let qa_font = RwSignal::new(String::from("var(--font-serif)"));

    let run_build = move |_| {
        let glyphs = state.glyphs.get_untracked();
        if glyphs.is_empty() {
            state.flash("저장된 손글씨 자소가 없습니다. 먼저 자소를 작성하거나 데모 시드를 채워주세요.");
            return;
        }
        let s = state.style.get_untracked();
        state.update_active_meta(|m| {
            m.family_name_ko = fam_ko.get_untracked();
            m.family_name_en = fam_en.get_untracked();
            m.style_name = style_name.get_untracked();
            m.author = author.get_untracked();
            m.version = version.get_untracked();
            m.license_text = license.get_untracked();
            m.style = s.clone();
        });
        let meta = state.active_project();
        let cs = charset.get_untracked();
        let bm = build_mode.get_untracked();

        let t0 = now_ms();
        let mut out = compile_full_ttf(&meta, &glyphs, cs, bm, &s, 0);
        out.duration_ms = (now_ms() - t0).max(1.0).round() as u64;

        let preview_bytes = out.ttf_bytes.clone();
        let fam = format!("MoaBuiltQa_{}", js_sys::Date::now() as u64);
        load_dynamic_ttf_font(preview_bytes, fam, move |loaded| {
            qa_font.set(format!("'{loaded}', var(--font-serif)"));
        });

        let score = out.validation.score;
        let ms = out.duration_ms;
        build_out.set(Some(out));
        state.flash(format!("Rust TrueType 빌드 완료 ({ms}ms · 검증 {score}/100점)!"));
    };

    let download_ttf = move |_| {
        if let Some(out) = build_out.get_untracked() {
            trigger_download(&out.filename, &out.ttf_bytes, "font/ttf");
            state.flash(format!("'{}' 폰트 파일 다운로드를 시작했습니다.", out.filename));
        }
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            <div>
                <h1 class="font-display" style="font-size:22px;font-weight:800;margin:0;">"빌드 & 100점 품질 검증실"</h1>
                <p style="font-size:12.5px;color:var(--ink-2);margin:4px 0 0;">
                    "브라우저 안의 순수 Rust 컴파일러가 Windows·macOS·아래아한글 호환 TrueType(.ttf) 바이너리를 즉시 빌드하고 표준 검증을 수행합니다."
                </p>
            </div>

            <div class="grid-12" style="align-items:start;">
                // Left: Metadata & Build Settings
                <div class="col-span-6" style="display:flex;flex-direction:column;gap:16px;">
                    <div class="card" style="display:flex;flex-direction:column;gap:14px;">
                        <h2 style="font-size:15px;margin:0;">"1. 폰트 메타데이터 (한/영 name 테이블)"</h2>
                        <div class="grid-2" style="gap:10px;">
                            <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                                "한글 패밀리명 (0x0412)"
                                <input class="input" prop:value=move || fam_ko.get() on:input=move |e| fam_ko.set(event_target_value(&e)) />
                            </label>
                            <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                                "영문 패밀리명 (0x0409)"
                                <input class="input" prop:value=move || fam_en.get() on:input=move |e| fam_en.set(event_target_value(&e)) />
                            </label>
                            <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                                "제작자"
                                <input class="input" prop:value=move || author.get() on:input=move |e| author.set(event_target_value(&e)) />
                            </label>
                            <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                                "버전 / 스타일"
                                <input class="input" prop:value=move || version.get() on:input=move |e| version.set(event_target_value(&e)) />
                            </label>
                        </div>
                        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;">
                            "라이선스 고지"
                            <input class="input" prop:value=move || license.get() on:input=move |e| license.set(event_target_value(&e)) />
                        </label>
                    </div>

                    <div class="card" style="display:flex;flex-direction:column;gap:14px;">
                        <h2 style="font-size:15px;margin:0;">"2. 문자셋 & 컴파일 모드"</h2>
                        <div class="grid-2" style="gap:8px;">
                            {[
                                (CharsetPreset::Ksx1001, "KS X 1001 상용 2,350자", "일반 문서·SNS 추천"),
                                (CharsetPreset::Ksx2780, "확장 실용 2,780자", "신조어·이름자 강화"),
                                (CharsetPreset::Full11172, "현대 한글 전체 11,172자", "가~힣 깨짐 0% 보장"),
                                (CharsetPreset::Ascii, "영문·숫자·기호 94자", "초경량 ASCII 전용"),
                            ].into_iter().map(|(cs, title, desc)| {
                                view! {
                                    <button
                                        type="button"
                                        class="card"
                                        style=move || format!(
                                            "padding:12px;text-align:left;cursor:pointer;border:{};background:{};",
                                            if charset.get() == cs { "2px solid var(--brand)" } else { "1px solid var(--hairline)" },
                                            if charset.get() == cs { "var(--brand-soft)" } else { "var(--surface)" }
                                        )
                                        on:click=move |_| charset.set(cs)
                                    >
                                        <div style="font-size:12.5px;font-weight:700;">{title}</div>
                                        <div style="font-size:11px;color:var(--ink-2);margin-top:2px;">{desc}</div>
                                    </button>
                                }
                            }).collect_view()}
                        </div>

                        <div class="grid-2" style="gap:8px;">
                            <button
                                type="button"
                                class=move || if build_mode.get() == BuildMode::Composite { "btn btn-primary" } else { "btn btn-outline" }
                                on:click=move |_| build_mode.set(BuildMode::Composite)
                            >
                                "Composite (초경량 ~644KB · 최고속)"
                            </button>
                            <button
                                type="button"
                                class=move || if build_mode.get() == BuildMode::Flatten { "btn btn-primary" } else { "btn btn-outline" }
                                on:click=move |_| build_mode.set(BuildMode::Flatten)
                            >
                                "Flatten (단일 윤곽선 · 최대 호환)"
                            </button>
                        </div>

                        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
                            <button type="button" class="btn btn-brand btn-lg" style="flex:1;" on:click=run_build>
                                "⚡ TrueType(.ttf) 즉시 빌드 & 100점 검증"
                            </button>
                            <button
                                type="button"
                                class="btn btn-outline"
                                on:click=move |_| {
                                    let pid = state.active_project_id.get_untracked();
                                    state.export_project_bundle(&pid);
                                }
                            >
                                "⬇ .moa.json 백업"
                            </button>
                        </div>
                    </div>
                </div>

                // Right: Build Result, Download & 100-Point Validator Report
                <div class="col-span-6" style="display:flex;flex-direction:column;gap:16px;">
                    {move || match build_out.get() {
                        None => view! {
                            <div class="card paper-grid" style="min-height:360px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;">
                                <span class="badge badge-brand">"READY TO CAST"</span>
                                <h3 class="font-display" style="margin:0;font-size:18px;">"왼쪽에서 [TrueType 즉시 빌드]를 눌러보세요"</h3>
                                <p style="font-size:12.5px;color:var(--ink-2);max-width:360px;margin:0;line-height:1.6;">
                                    "Rust WebAssembly 컴파일러가 브라우저 메모리에서 직접 .ttf 바이너리를 생성하고, OS/2 Wansung·한/영 name·cmap 커버리지를 100점 기준으로 검증합니다."
                                </p>
                            </div>
                        }.into_any(),
                        Some(out) => {
                            let val = out.validation.clone();
                            let kb = out.ttf_bytes.len() as f64 / 1024.0;
                            view! {
                                <div class="card" style="display:flex;flex-direction:column;gap:16px;">
                                    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
                                        <div>
                                            <span class=if val.passed { "badge badge-teal" } else { "badge badge-ochre" }>
                                                {format!("FONT VALIDATOR {}/100", val.score)}
                                            </span>
                                            <h2 class="font-display" style="font-size:20px;margin:8px 0 2px;">{out.filename.clone()}</h2>
                                            <div class="font-mono text-ink-2" style="font-size:11.5px;">
                                                {format!("{} 글리프 · {:.1} KB · {}ms", out.glyph_count, kb, out.duration_ms)}
                                            </div>
                                        </div>
                                        <button type="button" class="btn btn-teal btn-lg" on:click=download_ttf>
                                            "⬇ .TTF 다운로드"
                                        </button>
                                    </div>

                                    // 6-item binary validator breakdown
                                    <div style="display:flex;flex-direction:column;gap:8px;">
                                        {val.checks.into_iter().map(|chk| {
                                            view! {
                                                <div style="padding:10px 12px;border-radius:10px;background:var(--paper);border:1px solid var(--hairline);display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12px;">
                                                    <div>
                                                        <div style="font-weight:700;">{chk.name}</div>
                                                        <div style="font-size:11px;color:var(--ink-2);margin-top:2px;">{chk.detail}</div>
                                                    </div>
                                                    <span class=if chk.passed { "badge badge-teal" } else { "badge badge-anchor" }>
                                                        {if chk.passed { "PASS" } else { "FAIL" }}
                                                    </span>
                                                </div>
                                            }
                                        }).collect_view()}
                                    </div>

                                    // Live 30-char QA contact strip rendered with the freshly built TTF!
                                    <div style="padding:16px;border-radius:14px;background:var(--obsidian);color:#F8FAFC;">
                                        <div class="font-mono" style="font-size:10px;color:#94A3B8;margin-bottom:8px;">
                                            "LIVE 30-CHAR COLLISION QA (방금 빌드한 .TTF 실물 렌더링)"
                                        </div>
                                        <div style=move || format!("font-size:32px;line-height:1.45;letter-spacing:0.06em;font-family:{};", qa_font.get())>
                                            {REPRESENTATIVE_30}
                                        </div>
                                    </div>

                                    <div style="font-size:11.5px;color:var(--ink-2);background:var(--brand-soft);padding:12px;border-radius:12px;">
                                        <strong>"설치 방법: "</strong>
                                        "내려받은 .ttf 파일을 더블클릭 → Windows [설치] 또는 macOS 서체 관리자 [서체 설치]를 누르면 한글(HWP)·Word·포토샵에서 바로 사용할 수 있습니다."
                                    </div>
                                </div>
                            }.into_any()
                        }
                    }}
                </div>
            </div>
        </div>
    }
}
