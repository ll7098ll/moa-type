"""Contextual 8-set (8벌식) Hangul Jamo Composer."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.hangul.charset import CHOSEONG, JONGSEONG, JUNGSEONG, decompose_syllable

RULES_PATH = Path(__file__).parent / "layout_rules.json"


@dataclass(frozen=True)
class SlotBox:
    x: float
    y: float
    w: float
    h: float


@dataclass(frozen=True)
class ComponentPlacement:
    glyph_key: str
    role: str  # "L", "V", "T"
    slot: SlotBox
    is_exact_pro_variant: bool


class HangulComposer:
    """Resolves Hangul syllables into contextual 8-set Jamo placements."""

    def __init__(self, rules_path: Path = RULES_PATH) -> None:
        self.rules: dict[str, Any] = json.loads(rules_path.read_text(encoding="utf-8"))
        self.units_per_em: int = int(self.rules["units_per_em"])
        self.ascender: int = int(self.rules["ascender"])
        self.descender: int = int(self.rules["descender"])
        self.hangul_advance_width: int = int(self.rules["hangul_advance_width"])

        self._vowel_to_group: dict[int, str] = {}
        for group_name, indices in self.rules["vowel_groups"].items():
            for idx in indices:
                self._vowel_to_group[int(idx)] = group_name

        self._open_right_l = set(int(i) for i in self.rules["open_right_choseong"])
        self._complex_t = set(int(i) for i in self.rules["complex_jongseong"])

    def classify_syllable(self, l_idx: int, v_idx: int, t_idx: int) -> tuple[str, str, str, str | None]:
        """Return (slot_key, L_set, V_set, T_set_or_None) for given Jamo indices."""
        v_group = self._vowel_to_group[v_idx]
        has_t = t_idx > 0
        slot_key = f"{v_group}_{'with_t' if has_t else 'no_t'}"
        slot_cfg = self.rules["slots"][slot_key]

        l_set = slot_cfg["L_set"]
        if has_t:
            v_set = (
                slot_cfg.get("V_set_complex_t", slot_cfg["V_set_default"])
                if t_idx in self._complex_t
                else slot_cfg["V_set_default"]
            )
            t_set = slot_cfg["T_set"]
        else:
            v_set = (
                slot_cfg.get("V_set_open_right", slot_cfg["V_set_default"])
                if l_idx in self._open_right_l
                else slot_cfg["V_set_default"]
            )
            t_set = None
        return slot_key, l_set, v_set, t_set

    def resolve_syllable(
        self,
        ch: str,
        available_keys: set[str],
    ) -> list[ComponentPlacement] | None:
        """Resolve a Hangul syllable into component placements using available project glyph keys.

        Priority:
          1. Exact contextual Pro variant (e.g. jamo:L:0:set5)
          2. Quick base variant (e.g. jamo:L:0:base)
          3. Fallback for Jongseong: reuse matching Choseong base if simple consonant exists
        """
        parts = decompose_syllable(ch)
        if parts is None:
            return None
        l_idx, v_idx, t_idx = parts
        slot_key, l_set, v_set, t_set = self.classify_syllable(l_idx, v_idx, t_idx)
        slot_cfg = self.rules["slots"][slot_key]

        placements: list[ComponentPlacement] = []

        # 1. Choseong (L)
        l_key, l_exact = self._pick_key("L", l_idx, l_set, available_keys)
        if l_key is None:
            return None
        l_box = slot_cfg["L"]
        placements.append(ComponentPlacement(
            glyph_key=l_key,
            role="L",
            slot=SlotBox(l_box["x"], l_box["y"], l_box["w"], l_box["h"]),
            is_exact_pro_variant=l_exact,
        ))

        # 2. Jungseong (V)
        v_key, v_exact = self._pick_key("V", v_idx, v_set, available_keys)
        if v_key is None:
            return None
        v_box = slot_cfg["V"]
        placements.append(ComponentPlacement(
            glyph_key=v_key,
            role="V",
            slot=SlotBox(v_box["x"], v_box["y"], v_box["w"], v_box["h"]),
            is_exact_pro_variant=v_exact,
        ))

        # 3. Jongseong (T) if present
        if t_idx > 0 and t_set is not None:
            t_key, t_exact = self._pick_key("T", t_idx, t_set, available_keys)
            if t_key is None:
                # Fallback: if Jongseong character matches a Choseong (e.g. ㄱ, ㄴ, ㅁ, ㅇ...)
                t_char = JONGSEONG[t_idx]
                if t_char in CHOSEONG:
                    fallback_l_idx = CHOSEONG.index(t_char)
                    t_key, t_exact = self._pick_key("L", fallback_l_idx, "base", available_keys)
            if t_key is None:
                return None
            t_box = slot_cfg["T"]
            placements.append(ComponentPlacement(
                glyph_key=t_key,
                role="T",
                slot=SlotBox(t_box["x"], t_box["y"], t_box["w"], t_box["h"]),
                is_exact_pro_variant=t_exact,
            ))

        return placements

    def resolve_compat_jamo(self, ch: str, available_keys: set[str]) -> str | None:
        """Map standalone compatibility Jamo (ㄱ..ㅎ, ㅏ..ㅣ) to a drawn Jamo key."""
        if ch in CHOSEONG:
            idx = CHOSEONG.index(ch)
            key, _ = self._pick_key("L", idx, "set0", available_keys)
            return key
        if ch in JUNGSEONG:
            idx = JUNGSEONG.index(ch)
            key, _ = self._pick_key("V", idx, "set0", available_keys)
            return key
        if ch in JONGSEONG[1:]:
            idx = JONGSEONG.index(ch)
            key, _ = self._pick_key("T", idx, "set0", available_keys)
            return key
        return None

    @staticmethod
    def _pick_key(role: str, idx: int, variant: str, available_keys: set[str]) -> tuple[str | None, bool]:
        pro_key = f"jamo:{role}:{idx}:{variant}"
        if pro_key in available_keys:
            return pro_key, True
        base_key = f"jamo:{role}:{idx}:base"
        if base_key in available_keys:
            return base_key, False
        return None, False

    @staticmethod
    def compute_slot_transform(
        src_bounds: tuple[float, float, float, float],
        slot: SlotBox,
        jamo_scale: float = 1.0,
        max_upscale: float = 1.12,
    ) -> tuple[float, float, float, float]:
        """Compute (scale_x, scale_y, tx, ty) to map src_bounds=(x0,y0,x1,y1) into slot in canvas space.

        Caps upscaling per axis at `max_upscale` so thin single-bar strokes (ㅣ, ㅡ) keep uniform pen
        weight without inflating, while wide horizontal vowels (ㅗ, ㅜ) preserve full horizontal span
        in tight with-batchim slots (곰, 공, 국, 꿈).
        """
        x0, y0, x1, y1 = src_bounds
        src_w = max(x1 - x0, 1.0)
        src_h = max(y1 - y0, 1.0)

        target_w = slot.w * jamo_scale
        target_h = slot.h * jamo_scale

        sx = min(target_w / src_w, max_upscale * jamo_scale)
        sy = min(target_h / src_h, max_upscale * jamo_scale)

        dst_cx = slot.x + slot.w * 0.5
        dst_cy = slot.y + slot.h * 0.5
        src_cx = (x0 + x1) * 0.5
        src_cy = (y0 + y1) * 0.5

        tx = dst_cx - src_cx * sx
        ty = dst_cy - src_cy * sy
        return (sx, sy, tx, ty)
