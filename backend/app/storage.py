"""Atomic local JSON/SVG project storage, pre-build snapshot backups, and .hfont.zip export/import."""

from __future__ import annotations

import io
import json
import os
import re
import shutil
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.hangul.demo_seed import generate_demo_glyphs
from app.models import GlyphRecord, ProjectCreateRequest, ProjectMeta, ProjectUpdateRequest, utc_now_iso

DEFAULT_DATA_ROOT = Path(__file__).resolve().parents[1] / "data"


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9가-힣_-]+", "-", name.strip()).strip("-")
    if not slug:
        slug = "project"
    ts = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    return f"{slug[:32]}-{ts}"


def _safe_filename(key: str) -> str:
    """Encode glyph key into a safe cross-platform filename."""
    # Use hex encoding for char keys so Windows reserved characters (:, /, \, *, ?, ", <, >, |) never break!
    if key.startswith("jamo:"):
        return key.replace(":", "_") + ".json"
    if key.startswith("char:") and len(key) == 6:
        cp = ord(key[5])
        return f"char_u{cp:04X}.json"
    hex_part = key.encode("utf-8").hex()
    return f"key_{hex_part}.json"


def _atomic_write_json(path: Path, payload: dict) -> None:
    """Write JSON atomically via temp file + os.replace to prevent partial writes/corruption."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        os.replace(tmp_name, path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


class ProjectStore:
    """Manages HandFont Studio projects on local disk."""

    def __init__(self, data_root: Path = DEFAULT_DATA_ROOT) -> None:
        self.data_root = data_root
        self.projects_dir = data_root / "projects"
        self.exports_dir = data_root / "exports"
        self.backups_dir = data_root / "backups"
        for d in (self.projects_dir, self.exports_dir, self.backups_dir):
            d.mkdir(parents=True, exist_ok=True)

    def _project_dir(self, project_id: str) -> Path:
        safe_id = Path(project_id).name
        return self.projects_dir / safe_id

    def list_projects(self) -> list[dict]:
        projects: list[dict] = []
        if not self.projects_dir.exists():
            return projects
        for pdir in sorted(self.projects_dir.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
            meta_file = pdir / "meta.json"
            if not pdir.is_dir() or not meta_file.exists():
                continue
            try:
                meta = ProjectMeta.model_validate_json(meta_file.read_text(encoding="utf-8"))
                strokes_dir = pdir / "strokes"
                glyph_count = len(list(strokes_dir.glob("*.json"))) if strokes_dir.exists() else 0
                projects.append({
                    **meta.model_dump(),
                    "glyph_count": glyph_count,
                })
            except Exception:
                continue
        return projects

    def create_project(self, req: ProjectCreateRequest) -> ProjectMeta:
        pid = _slugify(req.name)
        pdir = self._project_dir(pid)
        pdir.mkdir(parents=True, exist_ok=True)
        (pdir / "strokes").mkdir(exist_ok=True)

        meta = ProjectMeta(
            id=pid,
            name=req.name,
            family_name_en=req.family_name_en,
            family_name_ko=req.family_name_ko,
            author=req.author,
        )
        _atomic_write_json(pdir / "meta.json", meta.model_dump())

        if req.seed_demo:
            demo_glyphs = generate_demo_glyphs()
            for rec in demo_glyphs.values():
                self.save_glyph(pid, rec)

        return meta

    def get_project(self, project_id: str) -> ProjectMeta:
        meta_file = self._project_dir(project_id) / "meta.json"
        if not meta_file.exists():
            raise FileNotFoundError(f"Project not found: {project_id}")
        return ProjectMeta.model_validate_json(meta_file.read_text(encoding="utf-8"))

    def update_project(self, project_id: str, req: ProjectUpdateRequest) -> ProjectMeta:
        meta = self.get_project(project_id)
        data = meta.model_dump()
        for field, value in req.model_dump(exclude_none=True).items():
            data[field] = value
        data["updated_at"] = utc_now_iso()
        updated = ProjectMeta.model_validate(data)
        _atomic_write_json(self._project_dir(project_id) / "meta.json", updated.model_dump())
        return updated

    def delete_project(self, project_id: str) -> None:
        pdir = self._project_dir(project_id)
        if pdir.exists():
            shutil.rmtree(pdir)

    def save_glyph(self, project_id: str, record: GlyphRecord) -> GlyphRecord:
        pdir = self._project_dir(project_id)
        if not (pdir / "meta.json").exists():
            raise FileNotFoundError(f"Project not found: {project_id}")
        record.updated_at = utc_now_iso()
        fname = _safe_filename(record.key)
        _atomic_write_json(pdir / "strokes" / fname, record.model_dump())
        return record

    def delete_glyph(self, project_id: str, glyph_key: str) -> bool:
        pdir = self._project_dir(project_id)
        fpath = pdir / "strokes" / _safe_filename(glyph_key)
        if fpath.exists():
            fpath.unlink()
            return True
        return False

    def load_all_glyphs(self, project_id: str) -> dict[str, GlyphRecord]:
        strokes_dir = self._project_dir(project_id) / "strokes"
        records: dict[str, GlyphRecord] = {}
        if not strokes_dir.exists():
            return records
        for fpath in strokes_dir.glob("*.json"):
            try:
                rec = GlyphRecord.model_validate_json(fpath.read_text(encoding="utf-8"))
                records[rec.key] = rec
            except Exception:
                continue
        return records

    def create_snapshot_backup(self, project_id: str) -> Path:
        """Create an automatic pre-build backup zip of project metadata and strokes."""
        pdir = self._project_dir(project_id)
        if not pdir.exists():
            raise FileNotFoundError(f"Project not found: {project_id}")
        ts = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        backup_path = self.backups_dir / f"{project_id}_{ts}.hfont.zip"
        self._write_project_zip(pdir, backup_path)
        # Keep only the 5 most recent automatic backups per project
        existing = sorted(
            self.backups_dir.glob(f"{project_id}_*.hfont.zip"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        for old in existing[5:]:
            old.unlink(missing_ok=True)
        return backup_path

    def export_project_zip_bytes(self, project_id: str) -> bytes:
        pdir = self._project_dir(project_id)
        if not pdir.exists():
            raise FileNotFoundError(f"Project not found: {project_id}")
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for file_path in pdir.rglob("*"):
                if file_path.is_file():
                    zf.write(file_path, arcname=file_path.relative_to(pdir).as_posix())
        return buf.getvalue()

    def import_project_zip_bytes(self, zip_bytes: bytes, new_name: Optional[str] = None) -> ProjectMeta:
        with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
            if "meta.json" not in zf.namelist():
                raise ValueError("Invalid .hfont.zip archive: missing meta.json")
            meta_raw = json.loads(zf.read("meta.json").decode("utf-8"))
            meta = ProjectMeta.model_validate(meta_raw)
            if new_name:
                meta.name = new_name
            new_id = _slugify(meta.name)
            meta.id = new_id
            meta.updated_at = utc_now_iso()

            pdir = self._project_dir(new_id)
            pdir.mkdir(parents=True, exist_ok=True)
            (pdir / "strokes").mkdir(exist_ok=True)
            _atomic_write_json(pdir / "meta.json", meta.model_dump())

            for member in zf.namelist():
                if member.startswith("strokes/") and member.endswith(".json"):
                    safe_name = Path(member).name
                    raw_bytes = zf.read(member)
                    # Validate GlyphRecord schema before writing
                    rec = GlyphRecord.model_validate_json(raw_bytes.decode("utf-8"))
                    _atomic_write_json(pdir / "strokes" / safe_name, rec.model_dump())
            return meta

    @staticmethod
    def _write_project_zip(pdir: Path, out_path: Path) -> None:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for file_path in pdir.rglob("*"):
                if file_path.is_file():
                    zf.write(file_path, arcname=file_path.relative_to(pdir).as_posix())
