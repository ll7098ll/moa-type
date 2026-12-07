"""MOA Type (모아) FastAPI Application."""

from __future__ import annotations

import base64
import io
import json
import os
import shutil
import socket
import tempfile
import uuid
from pathlib import Path
from typing import Literal, Optional
from urllib.parse import quote

import qrcode
from fastapi import FastAPI, File, Form, HTTPException, Query, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from app.ai_bridge.colab_bridge import export_ai_dataset_zip, import_ai_generated_zip
from app.engine.compiler import FontCompiler
from app.engine.specimen import render_qa_contact_sheet, render_specimen_pdf
from app.engine.validator import validate_font_file
from app.hangul.charset import (
    AI_REFERENCE_50,
    REPRESENTATIVE_30,
    get_ascii_catalog,
    get_pro_jamo_catalog,
    get_quick_jamo_catalog,
)
from app.hangul.demo_seed import generate_demo_glyphs
from app.hangul.extractor import SENTENCE_PRESETS, extract_sentence_jamo
from app.models import (
    BuildArtifactInfo,
    BuildRequest,
    BuildResult,
    GlyphRecord,
    PreviewRequest,
    ProjectCreateRequest,
    ProjectMeta,
    ProjectUpdateRequest,
    SentenceExtractRequest,
    StyleDNA,
)
from app.scanner.processor import scan_template_image
from app.scanner.template_pdf import TemplateType, generate_template_pdf_bytes
from app.storage import ProjectStore

app = FastAPI(
    title="MOA Type API",
    version="2.0.0",
    description="MOA Type (모아) — Local-first Korean (11,172) & English handwriting-to-font foundry",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

store = ProjectStore()
compiler = FontCompiler()


def _detect_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


def _make_qr_data_url(url: str) -> str:
    qr = qrcode.QRCode(version=1, box_size=6, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#1C1917", back_color="#FFFFFF")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


@app.get("/api/health")
def health(
    port: int = Query(default=8000, ge=1, le=65535),
    path: str = Query(default=""),
) -> dict:
    lan_ip = _detect_lan_ip()
    clean_path = path if path.startswith("/") else (f"/{path}" if path else "")
    lan_url = f"http://{lan_ip}:{port}{clean_path}"
    return {
        "status": "ok",
        "version": "1.0.0",
        "lan_ip": lan_ip,
        "lan_url": lan_url,
        "qr_data_url": _make_qr_data_url(lan_url),
        "default_build_mode": os.environ.get("BUILD_MODE", "flatten"),
    }


@app.get("/api/catalog")
def get_catalog() -> dict:
    return {
        "quick_jamo": get_quick_jamo_catalog(),
        "pro_jamo": get_pro_jamo_catalog(),
        "ascii": get_ascii_catalog(),
        "representative_30": REPRESENTATIVE_30,
        "ai_reference_50": AI_REFERENCE_50,
        "sentence_presets": SENTENCE_PRESETS,
    }


@app.post("/api/projects/{project_id}/extract-sentence")
def extract_sentence_preview(project_id: str, req: SentenceExtractRequest) -> dict:
    """Analyze a handwritten sentence, split strokes into L/V/T roles, and preview 67-Jamo coverage."""
    try:
        store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    return extract_sentence_jamo([item.model_dump() for item in req.items])


@app.post("/api/projects/{project_id}/apply-sentence")
def apply_sentence_to_project(project_id: str, req: SentenceExtractRequest) -> dict:
    """Extract Jamo from a handwritten sentence, synthesize all 67 Jamo, and save into project."""
    try:
        store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    result = extract_sentence_jamo([item.model_dump() for item in req.items])
    saved_keys: list[str] = []

    for rec_dict in result["synthesized_records"].values():
        rec = GlyphRecord.model_validate(rec_dict)
        store.save_glyph(project_id, rec)
        saved_keys.append(rec.key)

    # Save directly extracted records after synthesized so direct always wins
    for rec_dict in result["direct_records"].values():
        rec = GlyphRecord.model_validate(rec_dict)
        store.save_glyph(project_id, rec)
        saved_keys.append(rec.key)

    if req.save_syllable_overrides:
        for item in req.items:
            if item.strokes and 0xAC00 <= ord(item.char) <= 0xD7A3:
                ov = GlyphRecord(
                    key=f"char:{item.char}",
                    label=item.char,
                    category="hangul_override",
                    strokes=item.strokes,
                    source="canvas",
                )
                store.save_glyph(project_id, ov)
                saved_keys.append(ov.key)

    if req.apply_style_dna and result.get("style_dna"):
        dna = StyleDNA.model_validate(result["style_dna"])
        if dna.calibrated:
            store.update_project(project_id, ProjectUpdateRequest(style_dna=dna))

    return {
        "saved_count": len(set(saved_keys)),
        "coverage_summary": result["coverage_summary"],
        "missing_base_keys": result["missing_base_keys"],
        "style_dna": result.get("style_dna"),
    }


# ---------------------------------------------------------------------------
# Projects CRUD & Backup ZIP
# ---------------------------------------------------------------------------
@app.get("/api/projects")
def list_projects() -> list[dict]:
    return store.list_projects()


@app.post("/api/projects", response_model=ProjectMeta)
def create_project(req: ProjectCreateRequest) -> ProjectMeta:
    return store.create_project(req)


@app.get("/api/projects/{project_id}", response_model=ProjectMeta)
def get_project(project_id: str) -> ProjectMeta:
    try:
        return store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


@app.patch("/api/projects/{project_id}", response_model=ProjectMeta)
def update_project(project_id: str, req: ProjectUpdateRequest) -> ProjectMeta:
    try:
        return store.update_project(project_id, req)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


@app.delete("/api/projects/{project_id}")
def delete_project(project_id: str) -> dict:
    store.delete_project(project_id)
    return {"deleted": True, "id": project_id}


@app.get("/api/projects/{project_id}/export-zip")
def export_project_zip(project_id: str):
    try:
        data = store.export_project_zip_bytes(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    ascii_name = f"handfont_backup_{project_id.encode('ascii', 'ignore').decode() or 'project'}.hfont.zip"
    utf8_name = quote(f"{project_id}.hfont.zip")
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/zip",
        headers={
            "Content-Disposition": f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{utf8_name}"
        },
    )


@app.post("/api/projects/import-zip", response_model=ProjectMeta)
async def import_project_zip(
    file: UploadFile = File(...),
    new_name: Optional[str] = Form(default=None),
) -> ProjectMeta:
    raw = await file.read()
    try:
        return store.import_project_zip_bytes(raw, new_name=new_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ---------------------------------------------------------------------------
# Glyphs CRUD & Demo Seed
# ---------------------------------------------------------------------------
@app.get("/api/projects/{project_id}/glyphs")
def list_glyphs(project_id: str) -> dict[str, GlyphRecord]:
    try:
        store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    return store.load_all_glyphs(project_id)


@app.put("/api/projects/{project_id}/glyphs", response_model=GlyphRecord)
def save_glyph(project_id: str, record: GlyphRecord) -> GlyphRecord:
    try:
        return store.save_glyph(project_id, record)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


@app.post("/api/projects/{project_id}/glyphs/batch")
def save_glyphs_batch(project_id: str, records: list[GlyphRecord]) -> dict:
    try:
        store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    saved = 0
    for rec in records:
        store.save_glyph(project_id, rec)
        saved += 1
    return {"saved": saved}


@app.delete("/api/projects/{project_id}/glyphs/{glyph_key:path}")
def delete_glyph(project_id: str, glyph_key: str) -> dict:
    deleted = store.delete_glyph(project_id, glyph_key)
    return {"deleted": deleted, "key": glyph_key}


@app.post("/api/projects/{project_id}/seed-demo")
def seed_demo_glyphs(project_id: str, overwrite: bool = Query(default=False)) -> dict:
    try:
        store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    existing = store.load_all_glyphs(project_id)
    demo = generate_demo_glyphs()
    added = 0
    for key, rec in demo.items():
        if overwrite or key not in existing:
            store.save_glyph(project_id, rec)
            added += 1
    return {"added": added, "total": len(store.load_all_glyphs(project_id))}


# ---------------------------------------------------------------------------
# Live Preview (<300ms WOFF2) & Full Build + Validator + Specimen PDF
# ---------------------------------------------------------------------------
@app.post("/api/projects/{project_id}/preview")
def preview_woff2(project_id: str, req: PreviewRequest) -> Response:
    try:
        meta = store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    records = store.load_all_glyphs(project_id)
    woff2_bytes = compiler.compile_preview_woff2(meta, records, req.text, style_override=req.style)
    return Response(
        content=woff2_bytes,
        media_type="font/woff2",
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/projects/{project_id}/build", response_model=BuildResult)
def build_font(project_id: str, req: BuildRequest) -> BuildResult:
    try:
        meta = store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    records = store.load_all_glyphs(project_id)
    if not records:
        raise HTTPException(
            status_code=400,
            detail="저장된 손글씨 자소/글자가 없습니다. 먼저 자소를 그리거나 데모 시드를 불러오세요.",
        )

    # Automatic pre-build snapshot backup (Plan B safety net)
    store.create_snapshot_backup(project_id)

    build_id = uuid.uuid4().hex[:10]
    out_dir = store.exports_dir / build_id
    out_dir.mkdir(parents=True, exist_ok=True)

    # Allow env feature-flag override BUILD_MODE=composite
    effective_mode: Literal["flatten", "composite"] = (
        "composite" if os.environ.get("BUILD_MODE") == "composite" else req.build_mode
    )

    formats = list(req.formats)
    if "ttf" not in formats:
        # Ensure TTF is built for validation & specimen PDF even if user didn't check TTF
        formats_for_build = list(dict.fromkeys(["ttf", *formats]))
    else:
        formats_for_build = formats

    res = compiler.compile_full_font(
        meta=meta,
        records=records,
        output_dir=out_dir,
        charset=req.charset,
        formats=formats_for_build,  # type: ignore[arg-type]
        build_mode=effective_mode,
        style_override=req.style,
    )

    artifacts_map: dict[str, Path] = res["artifacts"]  # type: ignore[assignment]
    ttf_path = artifacts_map["ttf"]
    validation = validate_font_file(ttf_path, req.charset)

    specimen_url: Optional[str] = None
    qa_url: Optional[str] = None
    if req.include_specimen:
        qa_path = out_dir / "qa_30char.png"
        render_qa_contact_sheet(ttf_path, qa_path)
        qa_url = f"/api/exports/{build_id}/{qa_path.name}"

        spec_path = out_dir / f"{ttf_path.stem}_specimen.pdf"
        render_specimen_pdf(ttf_path, spec_path, meta, validation)
        specimen_url = f"/api/exports/{build_id}/{spec_path.name}"

    artifact_infos = [
        BuildArtifactInfo(
            format=fmt,
            filename=path.name,
            size_bytes=path.stat().st_size,
            download_url=f"/api/exports/{build_id}/{path.name}",
        )
        for fmt, path in artifacts_map.items()
        if fmt in req.formats
    ]

    return BuildResult(
        build_id=build_id,
        charset=req.charset,
        build_mode=effective_mode,
        duration_ms=int(res["duration_ms"]),
        peak_memory_mb=float(res["peak_memory_mb"]),
        artifacts=artifact_infos,
        specimen_pdf_url=specimen_url,
        qa_sheet_png_url=qa_url,
        validation=validation,
    )


@app.get("/api/exports/{build_id}/{filename}")
def download_export_file(build_id: str, filename: str):
    safe_build = Path(build_id).name
    safe_file = Path(filename).name
    fpath = store.exports_dir / safe_build / safe_file
    if not fpath.exists() or not fpath.is_file():
        raise HTTPException(status_code=404, detail="Artifact not found")
    return FileResponse(str(fpath), filename=safe_file)


# ---------------------------------------------------------------------------
# Paper Template PDF & OpenCV/vtracer Scanner (M3)
# ---------------------------------------------------------------------------
@app.get("/api/templates/{template_type}/pdf")
def download_template_pdf(
    template_type: TemplateType,
    project_name: str = Query(default="MOA Type"),
):
    pdf_bytes = generate_template_pdf_bytes(template_type, project_name=project_name)
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="moa_type_template_{template_type}.pdf"'},
    )


@app.post("/api/scanner/scan")
async def scan_paper_template(
    file: UploadFile = File(...),
    template_type: TemplateType = Form(default="quick_jamo"),
    page_index: int = Form(default=0),
    threshold_bias: int = Form(default=10),
    manual_corners_json: Optional[str] = Form(default=None),
) -> dict:
    raw = await file.read()
    manual_corners = None
    if manual_corners_json:
        try:
            manual_corners = json.loads(manual_corners_json)
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Invalid manual_corners_json")
    try:
        return scan_template_image(
            image_bytes=raw,
            template_type=template_type,
            page_index=page_index,
            threshold_bias=threshold_bias,
            manual_corners=manual_corners,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ---------------------------------------------------------------------------
# Google Colab AI Few-Shot Bridge (M4)
# ---------------------------------------------------------------------------
@app.get("/api/projects/{project_id}/ai-bridge/export")
def export_ai_bridge_pack(project_id: str):
    try:
        meta = store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    records = store.load_all_glyphs(project_id)
    if not records:
        raise HTTPException(status_code=400, detail="먼저 손글씨 자소나 샘플을 작성해 주세요.")

    tmp_dir = Path(tempfile.mkdtemp(prefix="moa_type_ai_"))
    try:
        zip_bytes = export_ai_dataset_zip(meta, records, tmp_dir)
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)

    ascii_name = f"{meta.family_name_en.encode('ascii', 'ignore').decode() or 'MoaHandFont'}_ai_colab_pack.zip"
    utf8_name = quote(f"{meta.family_name_en}_ai_colab_pack.zip")
    return StreamingResponse(
        io.BytesIO(zip_bytes),
        media_type="application/zip",
        headers={
            "Content-Disposition": f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{utf8_name}"
        },
    )


@app.post("/api/projects/{project_id}/ai-bridge/import")
async def import_ai_bridge_pack(project_id: str, file: UploadFile = File(...)) -> dict:
    try:
        store.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    raw = await file.read()
    try:
        imported = import_ai_generated_zip(raw)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"ZIP 파싱 실패: {exc}")

    for rec in imported:
        store.save_glyph(project_id, rec)
    return {
        "imported_count": len(imported),
        "sample_chars": [r.label for r in imported[:20]],
    }


# ---------------------------------------------------------------------------
# Serve built React frontend in production / LAN companion mode (SPA Fallback)
# ---------------------------------------------------------------------------
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa_frontend(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        dist_root = FRONTEND_DIST.resolve()
        candidate = (dist_root / full_path).resolve()
        if full_path and dist_root in candidate.parents and candidate.is_file():
            return FileResponse(str(candidate))
        index_html = dist_root / "index.html"
        if index_html.exists():
            return FileResponse(str(index_html))
        raise HTTPException(status_code=404, detail="Frontend build not found")
