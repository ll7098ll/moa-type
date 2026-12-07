use leptos::html;
use leptos::prelude::*;
use moa_engine::{stroke_to_contour, Contour, StrokeData};
use wasm_bindgen::JsCast;
use web_sys::{CanvasRenderingContext2d, CanvasWindingRule, HtmlCanvasElement, PointerEvent};

const CANVAS_SIZE: f64 = 500.0;
const SCALE_TO_EM: f64 = 2.0; // 500px CSS/internal -> 1000 Em-Square units

/// Pure Rust variable-pressure handwriting pad powered by HTML5 Canvas + `moa_engine::stroke_to_contour`.
#[component]
pub fn DrawingCanvas(
    /// Faint watermark character behind the writing box.
    #[prop(into)]
    guide_char: Signal<String>,
    /// Current strokes in 0..1000 Em-Square space.
    strokes: RwSignal<Vec<StrokeData>>,
    /// Optional scanned contours to render alongside strokes.
    #[prop(optional)]
    scan_contours: Option<Signal<Vec<Contour>>>,
    /// Optional callback invoked whenever strokes change (on pointerup / undo / clear).
    #[prop(optional)]
    on_change: Option<Callback<Vec<StrokeData>>>,
) -> impl IntoView {
    let canvas_ref = NodeRef::<html::Canvas>::new();
    let pen_size = RwSignal::new(42.0f64);
    let is_drawing = RwSignal::new(false);
    let active_points = RwSignal::new(Vec::<[f64; 3]>::new());
    let redo_stack = RwSignal::new(Vec::<StrokeData>::new());

    let redraw = move || {
        let Some(canvas) = canvas_ref.get() else {
            return;
        };
        let canvas_el: &HtmlCanvasElement = canvas.as_ref();
        let Ok(Some(ctx_obj)) = canvas_el.get_context("2d") else {
            return;
        };
        let Ok(ctx) = ctx_obj.dyn_into::<CanvasRenderingContext2d>() else {
            return;
        };

        // Background
        ctx.set_fill_style_str("#FFFFFF");
        ctx.fill_rect(0.0, 0.0, CANVAS_SIZE, CANVAS_SIZE);

        // Em-Square guidelines (center crosshair + baseline y=850 -> 425px + safe box)
        ctx.save();
        ctx.set_stroke_style_str("#DCE1EB");
        ctx.set_line_width(1.0);
        ctx.stroke_rect(50.0, 50.0, 400.0, 400.0);

        ctx.set_stroke_style_str("#E9ECF2");
        ctx.begin_path();
        ctx.move_to(250.0, 0.0);
        ctx.line_to(250.0, 500.0);
        ctx.move_to(0.0, 250.0);
        ctx.line_to(500.0, 250.0);
        ctx.stroke();

        // Optical baseline (y=850 in 1000-unit space -> 425px)
        ctx.set_stroke_style_str("rgba(37, 84, 255, 0.25)");
        ctx.begin_path();
        ctx.move_to(0.0, 425.0);
        ctx.line_to(500.0, 425.0);
        ctx.stroke();
        ctx.restore();

        // Faint guide watermark character
        let gch = guide_char.get_untracked();
        if !gch.is_empty() {
            ctx.save();
            ctx.set_fill_style_str("rgba(17, 19, 24, 0.08)");
            ctx.set_font("700 320px 'Pretendard Variable', 'Malgun Gothic', sans-serif");
            ctx.set_text_align("center");
            ctx.set_text_baseline("middle");
            let _ = ctx.fill_text(&gch, 250.0, 262.0);
            ctx.restore();
        }

        // Helper to paint closed contour
        let fill_contour = |c: &Contour, color: &str| {
            if c.len() < 3 {
                return;
            }
            ctx.set_fill_style_str(color);
            ctx.begin_path();
            ctx.move_to(c[0][0] / SCALE_TO_EM, c[0][1] / SCALE_TO_EM);
            for &[x, y] in c.iter().skip(1) {
                ctx.line_to(x / SCALE_TO_EM, y / SCALE_TO_EM);
            }
            ctx.close_path();
            ctx.fill();
        };

        // Render scanned contours if any (single compound path with even-odd rule so holes stay hollow)
        if let Some(sc_sig) = scan_contours {
            let sc_list = sc_sig.get_untracked();
            if !sc_list.is_empty() {
                ctx.set_fill_style_str("#111318");
                ctx.begin_path();
                for c in &sc_list {
                    if c.len() < 3 {
                        continue;
                    }
                    ctx.move_to(c[0][0] / SCALE_TO_EM, c[0][1] / SCALE_TO_EM);
                    for &[x, y] in c.iter().skip(1) {
                        ctx.line_to(x / SCALE_TO_EM, y / SCALE_TO_EM);
                    }
                    ctx.close_path();
                }
                ctx.fill_with_canvas_winding_rule(CanvasWindingRule::Evenodd);
            }
        }

        // Render committed strokes
        for s in &strokes.get_untracked() {
            let contour = stroke_to_contour(s, 0.0);
            fill_contour(&contour, "#111318");
        }

        // Render live in-progress stroke
        let cur_pts = active_points.get_untracked();
        if !cur_pts.is_empty() {
            let tmp = StrokeData {
                points: cur_pts,
                size: pen_size.get_untracked(),
                ..Default::default()
            };
            let contour = stroke_to_contour(&tmp, 0.0);
            fill_contour(&contour, "#2554FF");
        }
    };

    // Reactively redraw whenever strokes, guide_char, scan_contours, or active_points update
    Effect::new(move |_| {
        let _ = strokes.get();
        let _ = guide_char.get();
        let _ = active_points.get();
        if let Some(sc) = scan_contours {
            let _ = sc.get();
        }
        redraw();
    });

    let map_pointer = move |ev: &PointerEvent| -> Option<[f64; 3]> {
        let canvas = canvas_ref.get()?;
        let el: &HtmlCanvasElement = canvas.as_ref();
        let rect = el.get_bounding_client_rect();
        if rect.width() <= 0.0 || rect.height() <= 0.0 {
            return None;
        }
        let x = ((ev.client_x() as f64 - rect.left()) / rect.width() * 1000.0).clamp(0.0, 1000.0);
        let y = ((ev.client_y() as f64 - rect.top()) / rect.height() * 1000.0).clamp(0.0, 1000.0);
        let raw_p = ev.pressure() as f64;
        let p = if raw_p <= 0.01 || raw_p == 0.5 {
            0.65
        } else {
            raw_p.clamp(0.15, 1.0)
        };
        Some([x, y, p])
    };

    let on_pointer_down = move |ev: PointerEvent| {
        ev.prevent_default();
        if let Some(canvas) = canvas_ref.get() {
            let _ = canvas.set_pointer_capture(ev.pointer_id());
        }
        if let Some(pt) = map_pointer(&ev) {
            is_drawing.set(true);
            redo_stack.set(Vec::new());
            active_points.set(vec![pt]);
        }
    };

    let on_pointer_move = move |ev: PointerEvent| {
        if !is_drawing.get_untracked() {
            return;
        }
        ev.prevent_default();
        if let Some(pt) = map_pointer(&ev) {
            active_points.update(|pts| pts.push(pt));
        }
    };

    let finish_stroke = move |ev: PointerEvent| {
        if !is_drawing.get_untracked() {
            return;
        }
        ev.prevent_default();
        is_drawing.set(false);
        let pts = active_points.get_untracked();
        active_points.set(Vec::new());
        if !pts.is_empty() {
            let new_stroke = StrokeData {
                points: pts,
                contours: Vec::new(),
                size: pen_size.get_untracked(),
                thinning: 0.38,
                smoothing: 0.55,
                streamline: 0.5,
            };
            strokes.update(|list| list.push(new_stroke));
            if let Some(cb) = on_change {
                cb.run(strokes.get_untracked());
            }
        }
    };

    let on_undo = move |_| {
        let mut popped = None;
        strokes.update(|list| {
            popped = list.pop();
        });
        if let Some(s) = popped {
            redo_stack.update(|r| r.push(s));
            if let Some(cb) = on_change {
                cb.run(strokes.get_untracked());
            }
        }
    };

    let on_redo = move |_| {
        let mut restored = None;
        redo_stack.update(|r| {
            restored = r.pop();
        });
        if let Some(s) = restored {
            strokes.update(|list| list.push(s));
            if let Some(cb) = on_change {
                cb.run(strokes.get_untracked());
            }
        }
    };

    let on_clear = move |_| {
        strokes.set(Vec::new());
        redo_stack.set(Vec::new());
        if let Some(cb) = on_change {
            cb.run(Vec::new());
        }
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:10px;">
            <div class="canvas-frame">
                <canvas
                    node_ref=canvas_ref
                    width=500
                    height=500
                    class="canvas-el"
                    on:pointerdown=on_pointer_down
                    on:pointermove=on_pointer_move
                    on:pointerup=finish_stroke
                    on:pointercancel=finish_stroke
                />
            </div>

            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                <label style="display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--ink-2);">
                    <span style="font-weight:700;">"펜 굵기"</span>
                    <input
                        type="range"
                        min="18"
                        max="74"
                        class="range"
                        style="width:104px;"
                        prop:value=move || pen_size.get().to_string()
                        on:input=move |ev| {
                            if let Ok(v) = event_target_value(&ev).parse::<f64>() {
                                pen_size.set(v);
                            }
                        }
                    />
                    <span class="font-mono" style="font-size:11px;width:28px;">
                        {move || format!("{:.0}", pen_size.get())}
                    </span>
                </label>

                <div style="display:flex;align-items:center;gap:6px;">
                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        disabled=move || strokes.get().is_empty()
                        on:click=on_undo
                    >
                        "↶ 되돌리기"
                    </button>
                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        disabled=move || redo_stack.get().is_empty()
                        on:click=on_redo
                    >
                        "↷ 다시"
                    </button>
                    <button
                        type="button"
                        class="btn btn-danger btn-sm"
                        disabled=move || strokes.get().is_empty()
                        on:click=on_clear
                    >
                        "지우기"
                    </button>
                </div>
            </div>
        </div>
    }
}
