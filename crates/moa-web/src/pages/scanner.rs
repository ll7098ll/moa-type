use crate::state::StudioState;
use leptos::html;
use leptos::prelude::*;
use moa_engine::{
    quick_jamo_catalog, scan_rgba_grid, GlyphCategory, GlyphRecord, ScannedCellResult,
};
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsCast;
use web_sys::{
    CanvasRenderingContext2d, FileReader, HtmlCanvasElement, HtmlImageElement, HtmlInputElement,
    MouseEvent,
};

#[component]
pub fn PaperScannerPage(state: StudioState) -> impl IntoView {
    let img_canvas_ref = NodeRef::<html::Canvas>::new();
    let img_data_url = RwSignal::new(Option::<String>::None);
    let loaded_rgba = RwSignal::new(Option::<(Vec<u8>, usize, usize)>::None);
    let corners = RwSignal::new(Vec::<[f64; 2]>::new());
    let cols = RwSignal::new(5usize);
    let rows = RwSignal::new(4usize);
    let threshold_bias = RwSignal::new(0i32);
    let results = RwSignal::new(Vec::<ScannedCellResult>::new());

    let redraw_overlay = move || {
        let Some(canvas) = img_canvas_ref.get() else { return };
        let el: &HtmlCanvasElement = canvas.as_ref();
        let Some((ref rgba, w, h)) = loaded_rgba.get_untracked() else { return };
        el.set_width(w as u32);
        el.set_height(h as u32);
        let Ok(Some(ctx_obj)) = el.get_context("2d") else { return };
        let Ok(ctx) = ctx_obj.dyn_into::<CanvasRenderingContext2d>() else { return };
        if let Ok(id) = web_sys::ImageData::new_with_u8_clamped_array_and_sh(
            wasm_bindgen::Clamped(rgba.as_slice()),
            w as u32,
            h as u32,
        ) {
            let _ = ctx.put_image_data(&id, 0.0, 0.0);
        }
        let pts = corners.get_untracked();
        if !pts.is_empty() {
            ctx.set_stroke_style_str("#2554FF");
            ctx.set_line_width((w as f64 / 160.0).max(2.5));
            ctx.begin_path();
            ctx.move_to(pts[0][0] * w as f64, pts[0][1] * h as f64);
            for p in pts.iter().skip(1) {
                ctx.line_to(p[0] * w as f64, p[1] * h as f64);
            }
            if pts.len() == 4 {
                ctx.close_path();
            }
            ctx.stroke();

            let labels = ["1:좌상", "2:우상", "3:우하", "4:좌하"];
            for (i, p) in pts.iter().enumerate() {
                let cx = p[0] * w as f64;
                let cy = p[1] * h as f64;
                ctx.set_fill_style_str("#FF5C28");
                ctx.begin_path();
                let _ = ctx.arc(cx, cy, (w as f64 / 75.0).max(7.0), 0.0, std::f64::consts::TAU);
                ctx.fill();
                ctx.set_fill_style_str("#111318");
                ctx.set_font("bold 16px monospace");
                let _ = ctx.fill_text(labels[i], cx + 10.0, cy - 6.0);
            }
        }
    };

    Effect::new(move |_| {
        let _ = loaded_rgba.get();
        let _ = corners.get();
        redraw_overlay();
    });

    let on_upload = move |ev: web_sys::Event| {
        let Some(input) = ev.target().and_then(|t| t.dyn_into::<HtmlInputElement>().ok()) else {
            return;
        };
        let Some(file) = input.files().and_then(|f| f.get(0)) else { return };
        let Ok(reader) = FileReader::new() else { return };
        let reader_c = reader.clone();
        let onload = Closure::once(move |_: web_sys::Event| {
            let Ok(val) = reader_c.result() else { return };
            let Some(url) = val.as_string() else { return };
            img_data_url.set(Some(url.clone()));
            let Ok(img) = HtmlImageElement::new() else { return };
            let img_c = img.clone();
            let on_img = Closure::once(move |_: web_sys::Event| {
                let nat_w = img_c.natural_width().max(1) as f64;
                let nat_h = img_c.natural_height().max(1) as f64;
                let scale = (900.0 / nat_w.max(nat_h)).min(1.0);
                let w = (nat_w * scale).round().max(1.0) as u32;
                let h = (nat_h * scale).round().max(1.0) as u32;
                if let Some(doc) = web_sys::window().and_then(|win| win.document()) {
                    if let Ok(c) = doc.create_element("canvas") {
                        if let Ok(cel) = c.dyn_into::<HtmlCanvasElement>() {
                            cel.set_width(w);
                            cel.set_height(h);
                            if let Ok(Some(ctx_o)) = cel.get_context("2d") {
                                if let Ok(ctx) = ctx_o.dyn_into::<CanvasRenderingContext2d>() {
                                    let _ = ctx.draw_image_with_html_image_element_and_dw_and_dh(
                                        &img_c, 0.0, 0.0, w as f64, h as f64,
                                    );
                                    if let Ok(id) = ctx.get_image_data(0.0, 0.0, w as f64, h as f64) {
                                        loaded_rgba.set(Some((id.data().0, w as usize, h as usize)));
                                        corners.set(vec![
                                            [0.05, 0.05],
                                            [0.95, 0.05],
                                            [0.95, 0.95],
                                            [0.05, 0.95],
                                        ]);
                                        results.set(Vec::new());
                                    }
                                }
                            }
                        }
                    }
                }
            });
            img.set_onload(Some(on_img.as_ref().unchecked_ref()));
            on_img.forget();
            img.set_src(&url);
        });
        reader.set_onload(Some(onload.as_ref().unchecked_ref()));
        onload.forget();
        let _ = reader.read_as_data_url(&file);
    };

    let on_canvas_click = move |ev: MouseEvent| {
        let Some(canvas) = img_canvas_ref.get() else { return };
        let el: &HtmlCanvasElement = canvas.as_ref();
        let rect = el.get_bounding_client_rect();
        if rect.width() <= 0.0 || rect.height() <= 0.0 {
            return;
        }
        let nx = ((ev.client_x() as f64 - rect.left()) / rect.width()).clamp(0.0, 1.0);
        let ny = ((ev.client_y() as f64 - rect.top()) / rect.height()).clamp(0.0, 1.0);
        corners.update(|pts| {
            if pts.len() >= 4 {
                pts.clear();
            }
            pts.push([nx, ny]);
        });
    };

    let run_scan = move |_| {
        let Some((rgba, w, h)) = loaded_rgba.get_untracked() else {
            state.flash("먼저 손글씨 종이 사진을 업로드해 주세요.");
            return;
        };
        let pts = corners.get_untracked();
        if pts.len() != 4 {
            state.flash("이미지에서 네 모서리(좌상→우상→우하→좌하)를 4번 클릭해 주세요.");
            return;
        }
        let c = cols.get_untracked().max(1);
        let r = rows.get_untracked().max(1);
        let cat = quick_jamo_catalog();
        let keys: Vec<(String, String)> = cat
            .into_iter()
            .take(c * r)
            .map(|it| (it.key, it.label))
            .collect();
        let scanned = scan_rgba_grid(
            &rgba,
            w,
            h,
            [pts[0], pts[1], pts[2], pts[3]],
            c,
            r,
            &keys,
            threshold_bias.get_untracked(),
        );
        let found = scanned.iter().filter(|s| s.has_ink).count();
        results.set(scanned);
        state.flash(format!("Rust 원근 보정 완료! 잉크가 감지된 {found}개 칸을 벡터화했습니다."));
    };

    let import_scanned = move |_| {
        let list = results.get_untracked();
        let records: Vec<GlyphRecord> = list
            .into_iter()
            .filter(|c| c.has_ink && !c.contours.is_empty())
            .map(|c| {
                let category = if c.key.starts_with("jamo:L:") {
                    GlyphCategory::JamoL
                } else if c.key.starts_with("jamo:V:") {
                    GlyphCategory::JamoV
                } else {
                    GlyphCategory::JamoT
                };
                GlyphRecord {
                    key: c.key,
                    label: c.label,
                    category,
                    strokes: Vec::new(),
                    alternates: Vec::new(),
                    scan_contours: c.contours,
                    source: "scan".into(),
                    advance_width: None,
                    updated_at: String::new(),
                }
            })
            .collect();
        let n = records.len();
        if n == 0 {
            state.flash("가져올 벡터 셀이 없습니다.");
            return;
        }
        state.save_glyphs_batch(records);
        state.flash(format!("스캔된 {n}개 자소 윤곽선을 프로젝트에 반영했습니다!"));
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            <div>
                <h1 class="font-display" style="font-size:22px;font-weight:800;margin:0;">"브라우저 종이 스캔실 (Pure Rust Homography)"</h1>
                <p style="font-size:12.5px;color:var(--ink-2);margin:4px 0 0;">
                    "종이에 펜으로 적은 격자 사진을 올리고 4모서리(좌상→우상→우하→좌하)를 찍으면 브라우저 Rust 엔진이 원근 보정·그림자 제거·윤곽선 벡터화를 로컬에서 처리합니다."
                </p>
            </div>

            <div class="grid-12" style="align-items:start;">
                <div class="card col-span-7" style="display:flex;flex-direction:column;gap:14px;">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
                        <label class="btn btn-brand" style="cursor:pointer;">
                            "↑ 손글씨 사진 업로드 (JPG/PNG)"
                            <input type="file" accept="image/*" style="display:none;" on:change=on_upload />
                        </label>
                        <button type="button" class="btn btn-outline btn-sm" on:click=move |_| corners.set(Vec::new())>
                            "모서리 다시 찍기"
                        </button>
                        <button type="button" class="btn btn-primary btn-sm" on:click=run_scan>
                            "▶ Rust 원근 보정 & 벡터화"
                        </button>
                    </div>

                    <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--ink-2);">
                        <label style="display:flex;align-items:center;gap:6px;">
                            "열(Cols):"
                            <input type="number" min="1" max="10" class="input" style="width:68px;padding:5px 8px;"
                                prop:value=move || cols.get().to_string()
                                on:input={move |e| {
                                    if let Ok(v) = event_target_value(&e).parse::<usize>() {
                                        cols.set(v.clamp(1, 10));
                                    }
                                }}
                            />
                        </label>
                        <label style="display:flex;align-items:center;gap:6px;">
                            "행(Rows):"
                            <input type="number" min="1" max="10" class="input" style="width:68px;padding:5px 8px;"
                                prop:value=move || rows.get().to_string()
                                on:input={move |e| {
                                    if let Ok(v) = event_target_value(&e).parse::<usize>() {
                                        rows.set(v.clamp(1, 10));
                                    }
                                }}
                            />
                        </label>
                        <label style="display:flex;align-items:center;gap:6px;">
                            "임계값 보정:"
                            <input type="range" min="-25" max="25" class="range" style="width:90px;"
                                prop:value=move || threshold_bias.get().to_string()
                                on:input={move |e| {
                                    if let Ok(v) = event_target_value(&e).parse::<i32>() {
                                        threshold_bias.set(v);
                                    }
                                }}
                            />
                            <span class="font-mono">{move || threshold_bias.get()}</span>
                        </label>
                    </div>

                    <Show
                        when=move || img_data_url.get().is_some()
                        fallback=move || view! {
                            <div class="paper-grid" style="height:300px;border-radius:14px;border:1.5px dashed var(--hairline);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--ink-3);font-size:13px;">
                                <span>"종이에 격자 형태로 적은 글씨 사진을 업로드해 주세요."</span>
                                <span class="font-mono" style="font-size:11px;">"외부 서버 전송 없음 · 100% 브라우저 메모리 처리"</span>
                            </div>
                        }
                    >
                        <canvas
                            node_ref=img_canvas_ref
                            on:click=on_canvas_click
                            style="width:100%;height:auto;border-radius:12px;border:1px solid var(--hairline);cursor:crosshair;"
                        />
                    </Show>
                </div>

                <div class="card col-span-5" style="display:flex;flex-direction:column;gap:14px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <h2 style="font-size:15px;margin:0;">"추출된 벡터 셀"</h2>
                        <button
                            type="button"
                            class="btn btn-teal btn-sm"
                            disabled=move || results.get().iter().all(|c| !c.has_ink)
                            on:click=import_scanned
                        >
                            "✦ 프로젝트에 반영"
                        </button>
                    </div>

                    {move || {
                        let list = results.get();
                        if list.is_empty() {
                            view! {
                                <p style="font-size:12.5px;color:var(--ink-2);margin:0;line-height:1.6;">
                                    "사진을 올린 뒤 네 모서리를 클릭하고 [Rust 원근 보정 & 벡터화]를 실행하면 잉크가 검출된 자소 목록과 윤곽선 수가 표시됩니다."
                                </p>
                            }.into_any()
                        } else {
                            view! {
                                <div class="glyph-grid">
                                    {list.into_iter().map(|cell| {
                                        view! {
                                            <div class=if cell.has_ink { "glyph-tile done" } else { "glyph-tile" } style="padding:4px;">
                                                <span style="font-size:18px;font-weight:700;">{cell.label}</span>
                                                <span class="font-mono text-ink-3" style="font-size:9px;">
                                                    {if cell.has_ink { format!("{}획", cell.contours.len()) } else { "비어있음".into() }}
                                                </span>
                                            </div>
                                        }
                                    }).collect_view()}
                                </div>
                            }.into_any()
                        }
                    }}
                </div>
            </div>
        </div>
    }
}
