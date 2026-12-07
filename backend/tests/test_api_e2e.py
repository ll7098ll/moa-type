"""End-to-end FastAPI test suite covering projects, glyphs, preview, build, backups, templates, AI bridge."""

import io
import zipfile
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app import main
from app.storage import ProjectStore


def _make_client(tmp_path: Path) -> TestClient:
    main.store = ProjectStore(data_root=tmp_path)
    return TestClient(main.app)


def test_full_api_lifecycle_and_ai_bridge(tmp_path: Path):
    client = _make_client(tmp_path)

    # 1. Health + QR
    r = client.get("/api/health")
    assert r.status_code == 200
    health = r.json()
    assert health["status"] == "ok"
    assert health["qr_data_url"].startswith("data:image/png;base64,")

    # 2. Catalog
    r = client.get("/api/catalog")
    assert r.status_code == 200
    assert len(r.json()["quick_jamo"]) == 67

    # 3. Create project with demo seed
    r = client.post(
        "/api/projects",
        json={
            "name": "E2E 테스트체",
            "family_name_en": "E2EHand",
            "family_name_ko": "이투이체",
            "author": "Tester",
            "seed_demo": True,
        },
    )
    assert r.status_code == 200
    pid = r.json()["id"]

    # 4. Save a custom Hangul override glyph
    r = client.put(
        f"/api/projects/{pid}/glyphs",
        json={
            "key": "char:꿈",
            "label": "꿈",
            "category": "hangul_override",
            "strokes": [{"points": [[200, 200, 0.5], [800, 200, 0.6], [800, 800, 0.5]], "size": 45}],
            "svg_paths": [],
            "source": "canvas",
        },
    )
    assert r.status_code == 200

    # 5. Live subset WOFF2 preview
    r = client.post(f"/api/projects/{pid}/preview", json={"text": "꿈과 희망 2026!"})
    assert r.status_code == 200
    assert r.content[:4] == b"wOF2"

    # 6. Full Build (ASCII fast check + KSX1001) + automatic backup check
    r = client.post(
        f"/api/projects/{pid}/build",
        json={
            "charset": "ksx1001",
            "formats": ["ttf", "woff2"],
            "build_mode": "composite",
            "include_specimen": True,
        },
    )
    assert r.status_code == 200
    build = r.json()
    assert build["validation"]["passed"] is True
    assert build["validation"]["score"] == 100
    assert len(build["artifacts"]) == 2
    assert build["specimen_pdf_url"] is not None
    assert build["qa_sheet_png_url"] is not None

    # Verify automatic pre-build backup was created
    backups = list((tmp_path / "backups").glob(f"{pid}_*.hfont.zip"))
    assert len(backups) == 1

    # Download compiled TTF artifact
    ttf_url = build["artifacts"][0]["download_url"]
    r_dl = client.get(ttf_url)
    assert r_dl.status_code == 200 and len(r_dl.content) > 10000

    # 7. Export & Import .hfont.zip backup roundtrip
    r_zip = client.get(f"/api/projects/{pid}/export-zip")
    assert r_zip.status_code == 200
    r_imp = client.post(
        "/api/projects/import-zip",
        files={"file": ("backup.hfont.zip", r_zip.content, "application/zip")},
        data={"new_name": "복원된 프로젝트"},
    )
    assert r_imp.status_code == 200
    restored_id = r_imp.json()["id"]
    assert restored_id != pid
    restored_glyphs = client.get(f"/api/projects/{restored_id}/glyphs").json()
    assert "char:꿈" in restored_glyphs

    # 8. Paper Template PDF download
    r_pdf = client.get("/api/templates/quick_jamo/pdf")
    assert r_pdf.status_code == 200
    assert r_pdf.content[:4] == b"%PDF"

    # 9. AI Colab Bridge Export (50 PNGs + .ipynb) & Import (vectorized PNG ZIP)
    r_ai_exp = client.get(f"/api/projects/{pid}/ai-bridge/export")
    assert r_ai_exp.status_code == 200
    with zipfile.ZipFile(io.BytesIO(r_ai_exp.content), "r") as zf:
        names = zf.namelist()
        assert "MOA_Type_Colab_AI_Bridge.ipynb" in names
        assert "manifest.json" in names
        pngs = [n for n in names if n.startswith("references/") and n.endswith(".png")]
        assert len(pngs) == 50

    # Create a synthetic AI-generated PNG ZIP and import it
    ai_buf = io.BytesIO()
    with zipfile.ZipFile(ai_buf, "w") as zf:
        for ch in ("사랑"):
            im = Image.new("L", (128, 128), 255)
            d = ImageDraw.Draw(im)
            d.rectangle([30, 30, 98, 98], outline=0, width=10)
            pbuf = io.BytesIO()
            im.save(pbuf, format="PNG")
            zf.writestr(f"U+{ord(ch):04X}.png", pbuf.getvalue())

    r_ai_imp = client.post(
        f"/api/projects/{pid}/ai-bridge/import",
        files={"file": ("ai_gen.zip", ai_buf.getvalue(), "application/zip")},
    )
    assert r_ai_imp.status_code == 200
    assert r_ai_imp.json()["imported_count"] == 2
    glyphs_after = client.get(f"/api/projects/{pid}/glyphs").json()
    assert glyphs_after["char:사"]["source"] == "ai_import"
    assert glyphs_after["char:랑"]["source"] == "ai_import"


def test_spa_deep_link_fallback_and_qr_path(tmp_path: Path):
    client = _make_client(tmp_path)

    # QR path parameter embeds studio route into LAN URL
    r_qr = client.get("/api/health", params={"port": 8000, "path": "/studio/demo/sentence"})
    assert r_qr.status_code == 200
    assert r_qr.json()["lan_url"].endswith(":8000/studio/demo/sentence")

    # Unknown API routes must still return 404 (not swallowed by SPA fallback)
    r_api_404 = client.get("/api/does-not-exist")
    assert r_api_404.status_code == 404

    # Deep-link frontend routes must return index.html when dist exists
    if main.FRONTEND_DIST.exists() and (main.FRONTEND_DIST / "index.html").exists():
        for route in ("/", "/projects", "/studio/demo/playground", "/studio/demo/glyphs"):
            r_spa = client.get(route)
            assert r_spa.status_code == 200
            assert "text/html" in r_spa.headers.get("content-type", "")
