use crate::state::{trigger_download, Route, StudioState, StudioTab};
use leptos::html;
use leptos::prelude::*;
use moa_engine::{
    build_a4_pdf_from_jpegs, extract_jamo_from_scanned_cells, frame_norm_to_page_norm,
    get_template_layout, marker_centers_norm_page, marker_size_norm_page, scan_template_rgba,
    template_catalog, warp_rgba_preview, Contour, GlyphRecord, TemplateScanOutput, TemplateType,
};
use std::collections::BTreeSet;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::{JsCast, JsValue};
use web_sys::{
    CanvasRenderingContext2d, FileReader, HtmlCanvasElement, HtmlImageElement, HtmlInputElement,
    MouseEvent,
};

const PDF_CANVAS_W: u32 = 1240; // A4 @ 150 DPI
const PDF_CANVAS_H: u32 = 1754;
const PREVIEW_CANVAS_W: u32 = 420;
const PREVIEW_CANVAS_H: u32 = 594;
const WARPED_PREVIEW_W: usize = 360;
const WARPED_PREVIEW_H: usize = 534;

/// Draw one full A4 template page onto `canvas` using the exact single-source-of-truth geometry
/// from `moa_engine` (4 concentric 7x7 corner markers + non-photo-blue guide boxes & ghost hints).
fn draw_template_page_to_canvas(
    canvas: &HtmlCanvasElement,
    w: u32,
    h: u32,
    template_type: TemplateType,
    page_index: usize,
    project_name: &str,
) {
    canvas.set_width(w);
    canvas.set_height(h);
    let Ok(Some(ctx_obj)) = canvas.get_context("2d") else {
        return;
    };
    let Ok(ctx) = ctx_obj.dyn_into::<CanvasRenderingContext2d>() else {
        return;
    };

    let wf = w as f64;
    let hf = h as f64;
    let s = wf / 1240.0; // scale factor relative to 150 DPI A4 canvas

    // Pure white sheet background
    ctx.set_fill_style_str("#FFFFFF");
    ctx.fill_rect(0.0, 0.0, wf, hf);

    let layout = get_template_layout(template_type, page_index);

    // 1. Draw 4 high-contrast 7x7 concentric square finder markers (1:1:3:1:1)
    let centers = marker_centers_norm_page();
    let (mw_n, mh_n) = marker_size_norm_page();
    let marker_w = mw_n * wf;
    let marker_h = mh_n * hf;
    let marker_sz = marker_w.min(marker_h);
    let unit = marker_sz / 7.0;

    for &[nx, ny] in &centers {
        let cx = nx * wf;
        let cy = ny * hf;
        let x0 = cx - marker_sz * 0.5;
        let y0 = cy - marker_sz * 0.5;
        // White quiet zone
        ctx.set_fill_style_str("#FFFFFF");
        ctx.fill_rect(x0 - unit, y0 - unit, marker_sz + unit * 2.0, marker_sz + unit * 2.0);
        // Outer 7x7 black square
        ctx.set_fill_style_str("#000000");
        ctx.fill_rect(x0, y0, marker_sz, marker_sz);
        // Middle 5x5 white square
        ctx.set_fill_style_str("#FFFFFF");
        ctx.fill_rect(x0 + unit, y0 + unit, unit * 5.0, unit * 5.0);
        // Inner 3x3 black square
        ctx.set_fill_style_str("#000000");
        ctx.fill_rect(x0 + unit * 2.0, y0 + unit * 2.0, unit * 3.0, unit * 3.0);
    }

    // 2. Header title & instructions between top corner markers
    ctx.set_text_align("center");
    ctx.set_text_baseline("middle");
    ctx.set_fill_style_str("#111318");
    ctx.set_font(&format!(
        "700 {:.1}px 'Pretendard Variable', 'Malgun Gothic', sans-serif",
        25.0 * s
    ));
    let header_title = format!(
        "{} — {}  (Page {} / {})",
        project_name,
        template_type.pdf_title(),
        layout.page_index + 1,
        layout.total_pages
    );
    let _ = ctx.fill_text(&header_title, wf * 0.5, 68.0 * s);

    ctx.set_fill_style_str("#64748B");
    ctx.set_font(&format!(
        "500 {:.1}px 'Pretendard Variable', 'Malgun Gothic', sans-serif",
        15.5 * s
    ));
    let _ = ctx.fill_text(
        "검은 펜으로 하늘색 칸 안에 또렷하게 써 주세요 · 촬영/스캔 시 네 모서리 사각형 마커가 모두 보이게 맞춰 주세요",
        wf * 0.5,
        104.0 * s,
    );

    // 3. Draw template cells in non-photo-blue (high Blue channel >= 245 so scanner drops them cleanly!)
    let dash = js_sys::Array::of2(&JsValue::from_f64(4.0 * s), &JsValue::from_f64(4.0 * s));
    let no_dash = js_sys::Array::new();

    for cell in &layout.cells {
        let [fx0, fy0, fx1, fy1] = cell.cell_box;
        let [fwx0, fwy0, fwx1, fwy1] = cell.write_box;

        let (px0_n, py0_n) = frame_norm_to_page_norm(fx0, fy0);
        let (px1_n, py1_n) = frame_norm_to_page_norm(fx1, fy1);
        let (wx0_n, wy0_n) = frame_norm_to_page_norm(fwx0, fwy0);
        let (wx1_n, wy1_n) = frame_norm_to_page_norm(fwx1, fwy1);

        let x0 = px0_n * wf;
        let y0 = py0_n * hf;
        let cw = (px1_n - px0_n) * wf;
        let ch = (py1_n - py0_n) * hf;

        let wx0 = wx0_n * wf;
        let wy0 = wy0_n * hf;
        let ww = (wx1_n - wx0_n) * wf;
        let wh = (wy1_n - wy0_n) * hf;

        let inset = 3.5 * s;

        // Cell outer light-blue border
        ctx.set_stroke_style_str("#93C5FD");
        ctx.set_line_width((1.5 * s).max(0.75));
        ctx.stroke_rect(x0 + inset, y0 + inset, cw - inset * 2.0, ch - inset * 2.0);

        // Top header bar (light blue background)
        let header_h = (wy0 - y0 - inset * 1.3).max(16.0 * s);
        ctx.set_fill_style_str("#EFF6FF");
        ctx.fill_rect(x0 + inset + 0.8 * s, y0 + inset + 0.8 * s, cw - inset * 2.0 - 1.6 * s, header_h);

        // Header character label + index
        ctx.set_text_align("left");
        ctx.set_text_baseline("middle");
        ctx.set_fill_style_str("#1E3A8A");
        ctx.set_font(&format!(
            "700 {:.1}px 'Pretendard Variable', 'Malgun Gothic', sans-serif",
            22.0 * s
        ));
        let _ = ctx.fill_text(&cell.label, x0 + inset + 10.0 * s, y0 + inset + header_h * 0.54);

        ctx.set_text_align("right");
        ctx.set_fill_style_str("#60A5FA");
        ctx.set_font(&format!("600 {:.1}px 'JetBrains Mono', monospace", 13.0 * s));
        let _ = ctx.fill_text(
            &format!("#{}", cell.index + 1),
            x0 + cw - inset - 8.0 * s,
            y0 + inset + header_h * 0.54,
        );

        // Non-photo-blue dashed crosshair & baseline inside writing box
        let mid_x = wx0 + ww * 0.5;
        let mid_y = wy0 + wh * 0.5;
        let base_y = wy0 + wh * 0.82;

        ctx.save();
        let _ = ctx.set_line_dash(&dash);
        ctx.set_stroke_style_str("#DBEAFE");
        ctx.set_line_width((1.1 * s).max(0.5));
        ctx.begin_path();
        ctx.move_to(mid_x, wy0 + 2.0 * s);
        ctx.line_to(mid_x, wy0 + wh - 2.0 * s);
        ctx.move_to(wx0 + 2.0 * s, mid_y);
        ctx.line_to(wx0 + ww - 2.0 * s, mid_y);
        ctx.stroke();

        ctx.set_stroke_style_str("#BFDBFE");
        ctx.begin_path();
        ctx.move_to(wx0 + 2.0 * s, base_y);
        ctx.line_to(wx0 + ww - 2.0 * s, base_y);
        ctx.stroke();
        let _ = ctx.set_line_dash(&no_dash);
        ctx.restore();

        // Faint sky-blue ghost character hint (B = 255 -> invisible to Blue-channel ink extractor!)
        ctx.set_text_align("center");
        ctx.set_text_baseline("middle");
        ctx.set_fill_style_str("#DDF0FF");
        ctx.set_font(&format!(
            "700 {:.1}px 'Pretendard Variable', 'Malgun Gothic', sans-serif",
            (wh * 0.62).max(20.0 * s)
        ));
        let _ = ctx.fill_text(&cell.label, mid_x, wy0 + wh * 0.53);
    }

    // 4. Footer metadata between bottom corner markers
    ctx.set_text_align("center");
    ctx.set_text_baseline("middle");
    ctx.set_fill_style_str("#94A3B8");
    ctx.set_font(&format!("500 {:.1}px 'JetBrains Mono', monospace", 14.5 * s));
    let _ = ctx.fill_text(
        &format!(
            "MOA Type A4 Printable Sheet  |  Template: {}  |  Page {} / {}",
            template_type.id(),
            layout.page_index + 1,
            layout.total_pages
        ),
        wf * 0.5,
        hf - 56.0 * s,
    );
}

/// Pure-Rust base64 decoder for `canvas.toDataURL("image/jpeg", ...)` payloads.
fn decode_base64(input: &str) -> Vec<u8> {
    fn val(b: u8) -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len() * 3 / 4);
    let mut buf = 0u32;
    let mut bits = 0u8;
    for &b in bytes {
        if b == b'=' {
            break;
        }
        if let Some(v) = val(b) {
            buf = (buf << 6) | (v as u32);
            bits += 6;
            if bits >= 8 {
                bits -= 8;
                out.push(((buf >> bits) & 0xFF) as u8);
            }
        }
    }
    out
}

/// Generate and download a real multi-page A4 `.pdf` file completely inside the browser!
fn download_template_pdf(template_type: TemplateType, project_name: &str, family_en: &str) -> Result<usize, String> {
    let doc = web_sys::window()
        .and_then(|w| w.document())
        .ok_or_else(|| "브라우저 문서를 찾을 수 없습니다.".to_string())?;
    let el = doc
        .create_element("canvas")
        .map_err(|_| "캔버스 생성 실패".to_string())?;
    let canvas = el
        .dyn_into::<HtmlCanvasElement>()
        .map_err(|_| "캔버스 변환 실패".to_string())?;

    let first_layout = get_template_layout(template_type, 0);
    let total_pages = first_layout.total_pages;
    let mut jpeg_pages: Vec<Vec<u8>> = Vec::with_capacity(total_pages);

    for p in 0..total_pages {
        draw_template_page_to_canvas(&canvas, PDF_CANVAS_W, PDF_CANVAS_H, template_type, p, project_name);
        let data_url = canvas
            .to_data_url_with_type_and_encoder_options("image/jpeg", &JsValue::from_f64(0.90))
            .map_err(|_| "페이지 이미지 인코딩 실패".to_string())?;
        let b64 = data_url
            .split_once(',')
            .map(|(_, rhs)| rhs)
            .unwrap_or(&data_url);
        jpeg_pages.push(decode_base64(b64));
    }

    let page_refs: Vec<(&[u8], u32, u32)> = jpeg_pages
        .iter()
        .map(|bytes| (bytes.as_slice(), PDF_CANVAS_W, PDF_CANVAS_H))
        .collect();
    let pdf_bytes = build_a4_pdf_from_jpegs(&page_refs);

    let safe_stem: String = family_en
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    let stem = if safe_stem.is_empty() { "MOA" } else { &safe_stem };
    let filename = format!("{}_{}_A4.pdf", stem, template_type.filename_stem());
    trigger_download(&filename, &pdf_bytes, "application/pdf");
    Ok(total_pages)
}

/// Convert 0..1000 canvas contours into a single SVG `d` path string (for even-odd rendering).
fn contours_to_svg_d(contours: &[Contour]) -> String {
    let mut d = String::new();
    for c in contours {
        if c.len() < 3 {
            continue;
        }
        d.push_str(&format!("M{:.1} {:.1}", c[0][0], c[0][1]));
        for &[x, y] in c.iter().skip(1) {
            d.push_str(&format!(" L{:.1} {:.1}", x, y));
        }
        d.push_str(" Z ");
    }
    d
}

#[component]
pub fn PaperScannerPage(state: StudioState) -> impl IntoView {
    let catalog_step1 = template_catalog();
    let catalog_step2 = catalog_step1.clone();

    // Wizard state (1 = Download PDF, 2 = Upload & Deskew, 3 = Review & Import)
    let step = RwSignal::new(1u8);
    let template_type = RwSignal::new(TemplateType::QuickJamo);
    let page_index = RwSignal::new(0usize);
    let threshold_bias = RwSignal::new(0i32);
    let auto_extract_jamo = RwSignal::new(true);

    // Uploaded image RGBA buffer + manual 4-corner state
    let uploaded_name = RwSignal::new(Option::<String>::None);
    let loaded_rgba = RwSignal::new(Option::<(Vec<u8>, usize, usize)>::None);
    let manual_corners = RwSignal::new(Vec::<[f64; 2]>::new());
    let force_manual_mode = RwSignal::new(false);

    // Scan output & cell selection
    let scan_output = RwSignal::new(Option::<TemplateScanOutput>::None);
    let selected_keys = RwSignal::new(BTreeSet::<String>::new());
    let imported_banner = RwSignal::new(Option::<String>::None);

    // Canvas refs
    let preview_canvas_ref = NodeRef::<html::Canvas>::new();
    let manual_canvas_ref = NodeRef::<html::Canvas>::new();
    let warped_canvas_ref = NodeRef::<html::Canvas>::new();

    // Keep Step 1 A4 mini-preview canvas up to date whenever template or step=1 changes
    Effect::new(move |_| {
        let cur_step = step.get();
        let tt = template_type.get();
        let proj = state.active_project();
        if cur_step != 1 {
            return;
        }
        if let Some(canvas) = preview_canvas_ref.get() {
            let el: &HtmlCanvasElement = canvas.as_ref();
            draw_template_page_to_canvas(el, PREVIEW_CANVAS_W, PREVIEW_CANVAS_H, tt, 0, &proj.name);
        }
    });

    // Keep Step 2 Manual 4-Corner Picker canvas redrawn whenever image or corners change
    Effect::new(move |_| {
        let cur_step = step.get();
        let img_opt = loaded_rgba.get();
        let pts = manual_corners.get();
        let show_manual = force_manual_mode.get()
            || scan_output
                .get()
                .map(|o| o.needs_manual_corners)
                .unwrap_or(false);
        if cur_step != 2 || !show_manual {
            return;
        }
        let Some((ref rgba, w, h)) = img_opt else { return };
        let Some(canvas) = manual_canvas_ref.get() else { return };
        let el: &HtmlCanvasElement = canvas.as_ref();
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

        if !pts.is_empty() {
            ctx.set_stroke_style_str("#2554FF");
            ctx.set_line_width((w as f64 / 190.0).max(3.0));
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
            let r = (w as f64 / 65.0).max(9.0);
            for (i, p) in pts.iter().enumerate() {
                let cx = p[0] * w as f64;
                let cy = p[1] * h as f64;
                ctx.set_fill_style_str("#FF5C28");
                ctx.begin_path();
                let _ = ctx.arc(cx, cy, r, 0.0, std::f64::consts::TAU);
                ctx.fill();
                ctx.set_stroke_style_str("#FFFFFF");
                ctx.set_line_width(2.5);
                ctx.stroke();

                ctx.set_fill_style_str("#FFFFFF");
                ctx.set_text_align("center");
                ctx.set_text_baseline("middle");
                ctx.set_font(&format!("bold {:.0}px 'JetBrains Mono', monospace", (r * 1.15).max(12.0)));
                let _ = ctx.fill_text(&(i + 1).to_string(), cx, cy);

                ctx.set_fill_style_str("#111318");
                ctx.set_text_align("left");
                ctx.set_font(&format!("bold {:.0}px 'Pretendard Variable', sans-serif", (r * 1.25).max(13.0)));
                let _ = ctx.fill_text(labels[i], cx + r + 6.0, cy);
            }
        }
    });

    // Keep Step 3 Warped Sheet Preview canvas updated with detected green/gray cell overlays
    Effect::new(move |_| {
        let cur_step = step.get();
        let img_opt = loaded_rgba.get();
        let out_opt = scan_output.get();
        if cur_step != 3 {
            return;
        }
        let (Some((ref rgba, w, h)), Some(ref out)) = (img_opt, out_opt) else {
            return;
        };
        let Some(corners) = out.corners_norm else { return };
        let Some(canvas) = warped_canvas_ref.get() else { return };
        let el: &HtmlCanvasElement = canvas.as_ref();
        el.set_width(WARPED_PREVIEW_W as u32);
        el.set_height(WARPED_PREVIEW_H as u32);
        let Ok(Some(ctx_obj)) = el.get_context("2d") else { return };
        let Ok(ctx) = ctx_obj.dyn_into::<CanvasRenderingContext2d>() else { return };

        let warped = warp_rgba_preview(rgba, w, h, corners, WARPED_PREVIEW_W, WARPED_PREVIEW_H);
        if let Ok(id) = web_sys::ImageData::new_with_u8_clamped_array_and_sh(
            wasm_bindgen::Clamped(warped.as_slice()),
            WARPED_PREVIEW_W as u32,
            WARPED_PREVIEW_H as u32,
        ) {
            let _ = ctx.put_image_data(&id, 0.0, 0.0);
        }

        // Draw cell boxes (green = ink extracted, light gray = empty)
        for cell in &out.cells {
            let [x0, y0, x1, y1] = cell.write_box;
            let px = x0 * WARPED_PREVIEW_W as f64;
            let py = y0 * WARPED_PREVIEW_H as f64;
            let pw = (x1 - x0) * WARPED_PREVIEW_W as f64;
            let ph = (y1 - y0) * WARPED_PREVIEW_H as f64;
            if cell.has_ink {
                ctx.set_stroke_style_str("#0D9488");
                ctx.set_line_width(2.0);
            } else {
                ctx.set_stroke_style_str("rgba(148, 163, 184, 0.6)");
                ctx.set_line_width(1.0);
            }
            ctx.stroke_rect(px, py, pw, ph);
        }
    });

    // Helper: run scan on currently loaded RGBA image (auto-detect or explicit 4 corners)
    let execute_scan = move |explicit_corners: Option<[[f64; 2]; 4]>| {
        let Some((rgba, w, h)) = loaded_rgba.get_untracked() else {
            state.flash("먼저 작성한 서식 사진이나 스캔 이미지를 올려 주세요.");
            return;
        };
        let tt = template_type.get_untracked();
        let p_idx = page_index.get_untracked();
        let bias = threshold_bias.get_untracked();

        let out = scan_template_rgba(&rgba, w, h, tt, p_idx, explicit_corners, bias);
        imported_banner.set(None);

        if out.needs_manual_corners {
            manual_corners.set(Vec::new());
            force_manual_mode.set(true);
            scan_output.set(Some(out));
            step.set(2);
            state.flash("네 모서리 마커를 자동으로 찾지 못했습니다. 이미지에서 네 모서리를 순서대로 찍어 주세요.");
        } else {
            let auto_sel: BTreeSet<String> = out
                .cells
                .iter()
                .filter(|c| c.has_ink)
                .map(|c| c.key.clone())
                .collect();
            let count = out.extracted_count;
            let was_auto = out.auto_detected;
            selected_keys.set(auto_sel);
            force_manual_mode.set(false);
            scan_output.set(Some(out));
            step.set(3);
            if was_auto {
                state.flash(format!("네 모서리 마커 자동 보정 완료! 잉크가 감지된 {count}개 글자를 추출했습니다."));
            } else {
                state.flash(format!("수동 4모서리 원근 보정 완료! {count}개 글자를 추출했습니다."));
            }
        }
    };

    // File upload handler (both camera capture & gallery/scanner file input)
    let on_upload = move |ev: web_sys::Event| {
        let Some(input) = ev.target().and_then(|t| t.dyn_into::<HtmlInputElement>().ok()) else {
            return;
        };
        let Some(file) = input.files().and_then(|f| f.get(0)) else { return };
        uploaded_name.set(Some(file.name()));
        let Ok(reader) = FileReader::new() else { return };
        let reader_c = reader.clone();

        let onload = Closure::once(move |_: web_sys::Event| {
            let Ok(val) = reader_c.result() else { return };
            let Some(url) = val.as_string() else { return };
            let Ok(img) = HtmlImageElement::new() else { return };
            let img_c = img.clone();
            let on_img = Closure::once(move |_: web_sys::Event| {
                let nat_w = img_c.natural_width().max(1) as f64;
                let nat_h = img_c.natural_height().max(1) as f64;
                // Keep crisp resolution (up to 1400px) so finder markers and fine ink strokes stay sharp
                let scale = (1400.0 / nat_w.max(nat_h)).min(1.0);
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
                                        manual_corners.set(Vec::new());
                                        force_manual_mode.set(false);
                                        // Automatically detect markers & extract right away!
                                        execute_scan(None);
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
        // Reset input so re-uploading the same file triggers change again
        input.set_value("");
    };

    let on_manual_canvas_click = move |ev: MouseEvent| {
        let Some(canvas) = manual_canvas_ref.get() else { return };
        let el: &HtmlCanvasElement = canvas.as_ref();
        let rect = el.get_bounding_client_rect();
        if rect.width() <= 0.0 || rect.height() <= 0.0 {
            return;
        }
        let nx = ((ev.client_x() as f64 - rect.left()) / rect.width()).clamp(0.0, 1.0);
        let ny = ((ev.client_y() as f64 - rect.top()) / rect.height()).clamp(0.0, 1.0);

        let mut ready_quad: Option<[[f64; 2]; 4]> = None;
        manual_corners.update(|pts| {
            if pts.len() >= 4 {
                pts.clear();
            }
            pts.push([nx, ny]);
            if pts.len() == 4 {
                ready_quad = Some([pts[0], pts[1], pts[2], pts[3]]);
            }
        });
        if let Some(quad) = ready_quad {
            execute_scan(Some(quad));
        }
    };

    let handle_download_pdf = move |tt: TemplateType| {
        let proj = state.active_project();
        match download_template_pdf(tt, &proj.name, &proj.family_name_en) {
            Ok(pages) => {
                state.flash(format!("{} PDF 서식(A4 {}장)을 다운로드했습니다!", tt.label(), pages));
            }
            Err(e) => {
                state.flash(format!("PDF 생성 오류: {e}"));
            }
        }
    };

    let handle_import_selected = move |_| {
        let Some(out) = scan_output.get_untracked() else { return };
        let sel = selected_keys.get_untracked();
        let chosen_cells: Vec<_> = out
            .cells
            .into_iter()
            .filter(|c| c.has_ink && sel.contains(&c.key) && !c.contours.is_empty())
            .collect();

        if chosen_cells.is_empty() {
            state.flash("반영할 글자를 하나 이상 선택해 주세요.");
            return;
        }

        let direct_count = chosen_cells.len();
        let mut records: Vec<GlyphRecord> = chosen_cells
            .iter()
            .map(|c| GlyphRecord {
                key: c.key.clone(),
                label: c.label.clone(),
                category: c.category.clone(),
                strokes: Vec::new(),
                alternates: Vec::new(),
                scan_contours: c.contours.clone(),
                source: "scan".into(),
                advance_width: None,
                updated_at: String::new(),
            })
            .collect();

        let mut extra_jamo = 0usize;
        if out.template_type == TemplateType::Golden5Line && auto_extract_jamo.get_untracked() {
            let derived = extract_jamo_from_scanned_cells(&chosen_cells);
            extra_jamo = derived.len();
            records.extend(derived);
        }

        state.save_glyphs_batch(records);
        let msg = if extra_jamo > 0 {
            format!("선택한 {direct_count}개 글자 + 자동 분리된 {extra_jamo}개 한글 자소를 프로젝트에 반영했습니다!")
        } else {
            format!("선택한 {direct_count}개 손글씨 벡터를 프로젝트에 반영했습니다!")
        };
        imported_banner.set(Some(msg.clone()));
        state.flash(msg);
    };

    let go_playground = move |_| {
        let pid = state.active_project_id.get_untracked();
        state.navigate(Route::Studio {
            project_id: pid,
            tab: StudioTab::Playground,
            override_char: None,
        });
    };

    let total_pages_for_selected = move || {
        get_template_layout(template_type.get(), 0).total_pages
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            {/* Header + 3-Step Wizard Stepper */}
            <div class="card" style="display:flex;flex-direction:column;gap:16px;">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
                    <div>
                        <h1 class="font-display" style="font-size:22px;font-weight:800;margin:0;">
                            "종이 서식 스캔실"
                        </h1>
                        <p style="font-size:12.5px;color:var(--ink-2);margin:4px 0 0;">
                            "A4 PDF 서식을 받아 종이(또는 태블릿)에 직접 쓰고 올리면, 외부 서버 전송 없이 내 브라우저 안에서 네 모서리 자동 보정과 벡터 추출까지 완료됩니다."
                        </p>
                    </div>
                    <span class="badge badge-neutral">
                        "선택 서식: "
                        <strong style="color:var(--ink);">{move || template_type.get().label()}</strong>
                    </span>
                </div>

                <div class="scan-stepper">
                    {[
                        (1u8, "01", "A4 서식 PDF 받기", "네 모서리 마커 + 하늘색 가이드"),
                        (2u8, "02", "작성한 사진·스캔 올리기", "마커 자동 보정 · 수동 4점 폴백"),
                        (3u8, "03", "추출 글자 검수 & 반영", "벡터 미리보기 · 일괄 프로젝트 반영"),
                    ].into_iter().map(|(num, code, title, sub)| {
                        let is_disabled = move || {
                            num == 3 && scan_output.get().map(|o| o.needs_manual_corners).unwrap_or(true)
                        };
                        view! {
                            <button
                                type="button"
                                class=move || if step.get() == num { "scan-step-btn active" } else { "scan-step-btn" }
                                disabled=is_disabled
                                on:click=move |_| step.set(num)
                            >
                                <span class="scan-step-num">{code}</span>
                                <div style="min-width:0;">
                                    <div style="font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                        {title}
                                    </div>
                                    <div style=move || {
                                        if step.get() == num {
                                            "font-size:11px;color:#CBD5E1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"
                                        } else {
                                            "font-size:11px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"
                                        }
                                    }>
                                        {sub}
                                    </div>
                                </div>
                            </button>
                        }
                    }).collect_view()}
                </div>
            </div>

            {/* STEP 1: Select & Download A4 PDF Template */}
            <Show when=move || step.get() == 1>
                <div class="card" style="display:flex;flex-direction:column;gap:18px;">
                    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
                        <div>
                            <h2 style="font-size:16px;font-weight:800;margin:0;">"1단계. 인쇄·필기할 A4 PDF 서식 선택"</h2>
                            <p style="font-size:12px;color:var(--ink-3);margin:3px 0 0;">
                                "종이에 출력해 검은 펜으로 쓰거나, 아이패드·갤럭시탭(굿노트·삼성노트 등)에 PDF를 불러와 그 위에 직접 써도 됩니다."
                            </p>
                        </div>
                        <button type="button" class="btn btn-primary btn-sm" on:click=move |_| step.set(2)>
                            "이미 작성했어요 → 2단계(업로드) →"
                        </button>
                    </div>

                    <div class="grid-4">
                        {catalog_step1.iter().cloned().map(|info| {
                            let tt = info.template_type;
                            view! {
                                <div
                                    class=move || if template_type.get() == tt { "tpl-card selected" } else { "tpl-card" }
                                    on:click=move |_| {
                                        template_type.set(tt);
                                        page_index.set(0);
                                    }
                                >
                                    <div style="display:flex;flex-direction:column;gap:6px;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                            <Show when=move || info.recommended>
                                                <span class="badge badge-anchor">"추천"</span>
                                            </Show>
                                            <span class="font-mono text-ink-3" style="font-size:10.5px;margin-left:auto;">
                                                {format!("A4 {}장 · {}칸", info.total_pages, info.total_items)}
                                            </span>
                                        </div>
                                        <div style="font-size:14.5px;font-weight:800;color:var(--ink);">{info.label.clone()}</div>
                                        <div style="font-size:11.5px;color:var(--ink-2);line-height:1.45;">{info.description.clone()}</div>
                                    </div>
                                    <button
                                        type="button"
                                        class="btn btn-primary btn-sm"
                                        style="width:100%;"
                                        on:click=move |ev: MouseEvent| {
                                            ev.stop_propagation();
                                            template_type.set(tt);
                                            page_index.set(0);
                                            handle_download_pdf(tt);
                                        }
                                    >
                                        "⬇ A4 PDF 서식 다운로드"
                                    </button>
                                </div>
                            }
                        }).collect_view()}
                    </div>

                    {/* Live A4 Sheet Preview + Tips */}
                    <div class="grid-12" style="align-items:center;background:var(--paper);border:1px solid var(--hairline);border-radius:16px;padding:18px;">
                        <div class="col-span-4" style="display:flex;flex-direction:column;align-items:center;gap:8px;">
                            <canvas
                                node_ref=preview_canvas_ref
                                style="width:100%;max-width:250px;height:auto;border-radius:10px;border:1px solid var(--hairline);background:#FFFFFF;box-shadow:0 8px 24px rgba(17,19,24,0.08);"
                            />
                            <span class="font-mono text-ink-3" style="font-size:10.5px;">
                                {move || format!("{} · 1페이지 미리보기", template_type.get().label())}
                            </span>
                        </div>

                        <div class="col-span-8" style="display:flex;flex-direction:column;gap:12px;">
                            <div style="font-size:14px;font-weight:800;color:var(--ink);">
                                "깔끔하게 추출되는 작성 & 촬영 가이드"
                            </div>
                            <ul style="margin:0;padding-left:18px;font-size:12.5px;color:var(--ink-2);line-height:1.8;">
                                <li>
                                    <strong>"인쇄 / 태블릿 필기:"</strong>
                                    " A4 100% 배율로 인쇄하거나, 태블릿 필기 앱에 PDF를 불러와 검은색 펜으로 하늘색 칸 안에 또렷하게 써 주세요."
                                </li>
                                <li>
                                    <strong>"하늘색 가이드 자동 제거:"</strong>
                                    " 칸 테두리·십자선·연한 예시 글자는 파란색 채널 필터로 자동 제거되고 검은 잉크만 깔끔하게 벡터화됩니다."
                                </li>
                                <li>
                                    <strong>"네 모서리 마커 촬영:"</strong>
                                    " 종이 네 모서리의 검은 사각형 마커 4개가 모두 화면에 들어오도록 정면에서 촬영(또는 이미지 내보내기)해 주세요."
                                </li>
                            </ul>
                            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px;">
                                <button
                                    type="button"
                                    class="btn btn-brand"
                                    on:click=move |_| handle_download_pdf(template_type.get_untracked())
                                >
                                    {move || format!("⬇ {} PDF 내려받기", template_type.get().label())}
                                </button>
                                <button type="button" class="btn btn-outline" on:click=move |_| step.set(2)>
                                    "다음 단계(작성본 올리기) →"
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </Show>

            {/* STEP 2: Upload & Auto/Manual Deskew */}
            <Show when=move || step.get() == 2>
                <div class="card" style="display:flex;flex-direction:column;gap:18px;">
                    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
                        <div>
                            <h2 style="font-size:16px;font-weight:800;margin:0;">"2단계. 작성한 서식 올리기 & 원근 보정"</h2>
                            <p style="font-size:12px;color:var(--ink-3);margin:3px 0 0;">
                                "어떤 서식의 몇 번째 페이지인지 고른 뒤 사진이나 스캔 이미지를 올려 주세요."
                            </p>
                        </div>

                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:12px;">
                            <label style="display:flex;align-items:center;gap:6px;font-weight:600;color:var(--ink-2);">
                                <span>"서식"</span>
                                <select
                                    class="select"
                                    style="width:auto;padding:6px 10px;font-size:12px;"
                                    prop:value=move || template_type.get().id()
                                    on:change=move |ev| {
                                        template_type.set(TemplateType::from_id(&event_target_value(&ev)));
                                        page_index.set(0);
                                    }
                                >
                                    {catalog_step2.iter().cloned().map(|info| {
                                        view! { <option value=info.id>{info.label}</option> }
                                    }).collect_view()}
                                </select>
                            </label>

                            <label style="display:flex;align-items:center;gap:6px;font-weight:600;color:var(--ink-2);">
                                <span>"페이지"</span>
                                <select
                                    class="select"
                                    style="width:auto;padding:6px 10px;font-size:12px;"
                                    prop:value=move || page_index.get().to_string()
                                    on:change=move |ev| {
                                        if let Ok(v) = event_target_value(&ev).parse::<usize>() {
                                            page_index.set(v);
                                        }
                                    }
                                >
                                    {move || {
                                        let total = total_pages_for_selected();
                                        (0..total).map(|i| {
                                            view! { <option value=i.to_string()>{format!("Page {} / {}", i + 1, total)}</option> }
                                        }).collect_view()
                                    }}
                                </select>
                            </label>

                            <label style="display:flex;align-items:center;gap:6px;font-weight:600;color:var(--ink-2);">
                                <span>"잉크 감도"</span>
                                <input
                                    type="range"
                                    min="-20"
                                    max="30"
                                    class="range"
                                    style="width:86px;"
                                    prop:value=move || threshold_bias.get().to_string()
                                    on:input=move |ev| {
                                        if let Ok(v) = event_target_value(&ev).parse::<i32>() {
                                            threshold_bias.set(v);
                                        }
                                    }
                                />
                                <span class="font-mono" style="min-width:26px;text-align:right;">
                                    {move || threshold_bias.get()}
                                </span>
                            </label>
                        </div>
                    </div>

                    <div class="grid-2">
                        {/* Mobile / Tablet Direct Camera Capture */}
                        <label class="upload-drop primary">
                            <span class="badge badge-anchor">"CAMERA"</span>
                            <div style="font-size:14.5px;font-weight:800;color:var(--ink);">
                                "태블릿 · 모바일 카메라로 바로 촬영"
                            </div>
                            <div style="font-size:12px;color:var(--ink-2);">
                                "A4 용지의 네 모서리 사각형 마커가 모두 보이게 정면에서 촬영하세요"
                            </div>
                            <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                style="display:none;"
                                on:change=on_upload
                            />
                        </label>

                        {/* Gallery / Scanner / Tablet Export File Picker */}
                        <label class="upload-drop">
                            <span class="badge badge-neutral">"UPLOAD"</span>
                            <div style="font-size:14.5px;font-weight:800;color:var(--ink);">
                                {move || {
                                    uploaded_name
                                        .get()
                                        .map(|n| format!("선택됨: {n} (다시 선택)"))
                                        .unwrap_or_else(|| "사진첩 · 스캔 · 태블릿 이미지 선택".into())
                                }}
                            </div>
                            <div style="font-size:12px;color:var(--ink-3);">
                                "JPG · PNG · WebP 업로드 → 마커 자동 인식 & 벡터 글자 추출"
                            </div>
                            <input type="file" accept="image/*" style="display:none;" on:change=on_upload />
                        </label>
                    </div>

                    {/* Plan B: Manual 4-Corner Picker (auto-opens when auto-detection fails or user requests adjustment) */}
                    <Show when=move || {
                        loaded_rgba.get().is_some()
                            && (force_manual_mode.get()
                                || scan_output.get().map(|o| o.needs_manual_corners).unwrap_or(false))
                    }>
                        <div style="border-radius:16px;border:1.5px solid rgba(217,119,6,0.4);background:var(--ochre-soft);padding:18px;display:flex;flex-direction:column;gap:12px;">
                            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
                                <div style="font-size:12.5px;color:var(--ink);line-height:1.5;">
                                    <strong>"수동 4모서리 보정 (Plan B): "</strong>
                                    "아래 이미지에서 네 모서리 사각형 마커의 중심을 순서대로 클릭해 주세요 → "
                                    <strong>"1) 좌상 → 2) 우상 → 3) 우하 → 4) 좌하"</strong>
                                    <span class="font-mono" style="margin-left:8px;">
                                        {move || format!("({}/4)", manual_corners.get().len())}
                                    </span>
                                </div>
                                <div style="display:flex;gap:8px;">
                                    <button
                                        type="button"
                                        class="btn btn-outline btn-sm"
                                        on:click=move |_| manual_corners.set(Vec::new())
                                    >
                                        "점 초기화"
                                    </button>
                                    <button
                                        type="button"
                                        class="btn btn-primary btn-sm"
                                        disabled=move || manual_corners.get().len() != 4
                                        on:click=move |_| {
                                            let pts = manual_corners.get_untracked();
                                            if pts.len() == 4 {
                                                execute_scan(Some([pts[0], pts[1], pts[2], pts[3]]));
                                            }
                                        }
                                    >
                                        "▶ 이 4모서리로 추출"
                                    </button>
                                </div>
                            </div>

                            <div style="display:flex;justify-content:center;">
                                <canvas
                                    node_ref=manual_canvas_ref
                                    on:click=on_manual_canvas_click
                                    style="max-width:560px;width:100%;height:auto;border-radius:12px;border:1px solid var(--hairline);background:#FFFFFF;cursor:crosshair;"
                                />
                            </div>
                        </div>
                    </Show>
                </div>
            </Show>

            {/* STEP 3: Review Extracted Vector Cells & Import */}
            <Show when=move || {
                step.get() == 3 && scan_output.get().map(|o| !o.needs_manual_corners).unwrap_or(false)
            }>
                <div class="card" style="display:flex;flex-direction:column;gap:18px;">
                    {/* Top Action Bar */}
                    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
                            <span class="badge badge-teal">
                                {move || {
                                    let out = scan_output.get();
                                    match out {
                                        Some(o) if o.auto_detected => {
                                            format!("✦ 마커 자동 보정 완료 · {}자 추출", o.extracted_count)
                                        }
                                        Some(o) => {
                                            format!("✓ 수동 4모서리 보정 완료 · {}자 추출", o.extracted_count)
                                        }
                                        None => String::new(),
                                    }
                                }}
                            </span>

                            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink-2);font-weight:600;">
                                <span>"잉크 감도"</span>
                                <input
                                    type="range"
                                    min="-20"
                                    max="30"
                                    class="range"
                                    style="width:82px;"
                                    prop:value=move || threshold_bias.get().to_string()
                                    on:input=move |ev| {
                                        if let Ok(v) = event_target_value(&ev).parse::<i32>() {
                                            threshold_bias.set(v);
                                        }
                                    }
                                />
                                <span class="font-mono">{move || threshold_bias.get()}</span>
                            </label>

                            <button
                                type="button"
                                class="btn btn-outline btn-sm"
                                on:click=move |_| {
                                    let c = scan_output.get_untracked().and_then(|o| o.corners_norm);
                                    execute_scan(c);
                                }
                            >
                                "↻ 재추출"
                            </button>

                            <button
                                type="button"
                                class="btn btn-outline btn-sm"
                                on:click=move |_| {
                                    manual_corners.set(Vec::new());
                                    force_manual_mode.set(true);
                                    step.set(2);
                                }
                            >
                                "모서리 수동 조정"
                            </button>
                        </div>

                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                            <button
                                type="button"
                                class="btn btn-outline btn-sm"
                                on:click=move |_| {
                                    let total = total_pages_for_selected();
                                    let cur = page_index.get_untracked();
                                    if cur + 1 < total {
                                        page_index.set(cur + 1);
                                    }
                                    force_manual_mode.set(false);
                                    step.set(2);
                                }
                            >
                                "다른 페이지 올리기"
                            </button>
                            <button
                                type="button"
                                class="btn btn-anchor"
                                disabled=move || selected_keys.get().is_empty()
                                on:click=handle_import_selected
                            >
                                {move || format!("✓ 선택한 {}개 글자 프로젝트에 반영", selected_keys.get().len())}
                            </button>
                        </div>
                    </div>

                    {/* Golden 5-Line auto Jamo extraction option */}
                    <Show when=move || template_type.get() == TemplateType::Golden5Line>
                        <label style="display:flex;align-items:center;gap:8px;padding:10px 14px;border-radius:12px;background:var(--brand-soft);font-size:12px;color:var(--ink);cursor:pointer;">
                            <input
                                type="checkbox"
                                prop:checked=move || auto_extract_jamo.get()
                                on:change=move |ev| auto_extract_jamo.set(event_target_checked(&ev))
                            />
                            <span>
                                <strong>"골든 5줄 한글 자소 자동 분리:"</strong>
                                " 스캔한 한글 음절에서 초·중·종성 기본 자소를 자동으로 분리·합성해 11,172자 조합에도 함께 반영합니다."
                            </span>
                        </label>
                    </Show>

                    {/* Import success banner with jump to Playground */}
                    <Show when=move || imported_banner.get().is_some()>
                        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:12px 16px;border-radius:12px;background:var(--teal-soft);border:1px solid rgba(13,148,136,0.3);color:var(--teal);font-size:12.5px;font-weight:700;">
                            <span>{move || imported_banner.get().unwrap_or_default()}</span>
                            <button type="button" class="btn btn-teal btn-sm" on:click=go_playground>
                                "라이브 시편실에서 바로 써보기 →"
                            </button>
                        </div>
                    </Show>

                    {/* 12-Col Review Grid: Warped Sheet (Left 4) + Vector Cell Tiles (Right 8) */}
                    <div class="grid-12" style="align-items:start;">
                        <div class="col-span-4" style="display:flex;flex-direction:column;gap:8px;">
                            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
                                <strong style="color:var(--ink);">"원근 보정 시트"</strong>
                                <span class="font-mono text-ink-3" style="font-size:10.5px;">
                                    {move || format!("Page {} / {}", page_index.get() + 1, total_pages_for_selected())}
                                </span>
                            </div>
                            <canvas
                                node_ref=warped_canvas_ref
                                style="width:100%;height:auto;border-radius:12px;border:1px solid var(--hairline);background:var(--paper);"
                            />
                            <span style="font-size:11px;color:var(--ink-3);">
                                "초록 테두리 칸에서 손글씨 잉크가 감지되었습니다. 칸 위치가 어긋났다면 [모서리 수동 조정]을 눌러 주세요."
                            </span>
                        </div>

                        <div class="col-span-8" style="display:flex;flex-direction:column;gap:10px;">
                            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
                                <strong style="color:var(--ink);">
                                    {move || format!("추출 글자 검수 ({}개 선택됨)", selected_keys.get().len())}
                                </strong>
                                <div style="display:flex;gap:12px;">
                                    <button
                                        type="button"
                                        class="btn btn-ghost btn-sm"
                                        on:click=move |_| {
                                            if let Some(out) = scan_output.get_untracked() {
                                                selected_keys.set(
                                                    out.cells
                                                        .into_iter()
                                                        .filter(|c| c.has_ink)
                                                        .map(|c| c.key)
                                                        .collect(),
                                                );
                                            }
                                        }
                                    >
                                        "전체 선택"
                                    </button>
                                    <button
                                        type="button"
                                        class="btn btn-ghost btn-sm"
                                        on:click=move |_| selected_keys.set(BTreeSet::new())
                                    >
                                        "선택 해제"
                                    </button>
                                </div>
                            </div>

                            <div class="scan-cell-grid">
                                {move || {
                                    let cells = scan_output
                                        .get()
                                        .map(|o| o.cells)
                                        .unwrap_or_default();
                                    cells
                                        .into_iter()
                                        .map(|cell| {
                                            let key_for_class = cell.key.clone();
                                            let key_for_click = cell.key.clone();
                                            let has_ink = cell.has_ink;
                                            let svg_d = contours_to_svg_d(&cell.contours);
                                            let pct = (cell.ink_ratio * 100.0).clamp(0.0, 99.9);
                                            view! {
                                                <button
                                                    type="button"
                                                    disabled=!has_ink
                                                    class=move || {
                                                        if has_ink && selected_keys.get().contains(&key_for_class) {
                                                            "scan-cell-card checked"
                                                        } else {
                                                            "scan-cell-card"
                                                        }
                                                    }
                                                    on:click=move |_| {
                                                        if !has_ink {
                                                            return;
                                                        }
                                                        selected_keys.update(|set| {
                                                            if set.contains(&key_for_click) {
                                                                set.remove(&key_for_click);
                                                            } else {
                                                                set.insert(key_for_click.clone());
                                                            }
                                                        });
                                                    }
                                                >
                                                    <div style="width:100%;display:flex;justify-content:space-between;align-items:center;font-size:11px;">
                                                        <strong style="color:var(--ink);">{cell.label}</strong>
                                                        <span class="font-mono text-ink-3" style="font-size:9.5px;">
                                                            {if has_ink { format!("{pct:.1}%") } else { "빈 칸".into() }}
                                                        </span>
                                                    </div>
                                                    <div style="width:62px;height:62px;border-radius:8px;border:1px solid var(--hairline);background:#FFFFFF;display:flex;align-items:center;justify-content:center;overflow:hidden;">
                                                        <Show
                                                            when=move || has_ink
                                                            fallback=move || view! {
                                                                <span class="font-mono text-ink-3" style="font-size:10px;">"-"</span>
                                                            }
                                                        >
                                                            <svg viewBox="0 0 1000 1000" style="width:58px;height:58px;display:block;">
                                                                <path d=svg_d.clone() fill="#111318" fill-rule="evenodd" />
                                                            </svg>
                                                        </Show>
                                                    </div>
                                                </button>
                                            }
                                        })
                                        .collect_view()
                                }}
                            </div>
                        </div>
                    </div>
                </div>
            </Show>
        </div>
    }
}
