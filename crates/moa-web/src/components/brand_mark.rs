use leptos::prelude::*;

#[component]
pub fn BrandMark(
    #[prop(optional)] compact: bool,
    #[prop(optional)] subtitle: Option<&'static str>,
) -> impl IntoView {
    view! {
        <div style="display:inline-flex;align-items:center;gap:10px;user-select:none;">
            <svg width="34" height="34" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0;">
                <rect x="2" y="2" width="60" height="60" rx="15" fill="#111318" />
                <rect x="13" y="13" width="21" height="21" rx="5" fill="#FFFFFF" />
                <rect x="18.5" y="18.5" width="10" height="10" rx="2.2" fill="#111318" />
                <rect x="39" y="13" width="12" height="27" rx="6" fill="#2554FF" />
                <rect x="13" y="39" width="21" height="12" rx="6" fill="#FF5C28" />
                <circle cx="45" cy="45" r="5" fill="#14B8A6" />
            </svg>
            {(!compact).then(|| view! {
                <div style="display:flex;flex-direction:column;">
                    <div style="display:flex;align-items:baseline;gap:6px;line-height:1;">
                        <span class="font-display" style="font-size:15.5px;font-weight:800;letter-spacing:-0.02em;color:var(--ink);">
                            "MOA "
                            <span class="text-brand">"Type"</span>
                        </span>
                        <span style="font-size:11px;font-weight:700;color:var(--ink-3);">"모아"</span>
                    </div>
                    {subtitle.map(|sub| view! {
                        <span style="font-size:10.5px;color:var(--ink-3);margin-top:2px;line-height:1;">{sub}</span>
                    })}
                </div>
            })}
        </div>
    }
}
