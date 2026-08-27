#!/usr/bin/env python3
"""Build the Airen Interakt follow-up template map from the approved template doc.

`docs/whatsapp-templates-airen-meta.md` is the source of truth for the approved
Airen templates: how many body placeholders each one has, what each placeholder
means and which Supabase header image it uses.

Placeholder counts come from the template body copy rather than the "Variables"
row, because Interakt rejects a send whose `bodyValues` length does not match the
placeholders in the approved template, and a few Variables rows disagree with the
copy that was actually submitted to Meta (see `airen_palms_1`, where the copy
uses {{2}} for the lead's requirement and {{3}} for the project name).

Each placeholder becomes either a personalised slot (filled per lead at send
time) or a fixed string taken from the documented sample value.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

DOC = Path(__file__).resolve().parents[1] / "docs" / "whatsapp-templates-airen-meta.md"

SERIES = {
    "repose": {"project": "Safal Repose", "location": "Indore"},
    "palms": {"project": "Akashneem Palms", "location": "Indore"},
    "vara": {"project": "Akashneem Vara", "location": "Piplya Malhar, Mhow"},
    "garden": {"project": "Safal Garden City", "location": "Hingoniya, Khatri Khedi, Indore"},
    "vrindavan": {"project": "Safal Vrindavan", "location": "Indore"},
}
STEPS = 10
VISIT_UPDATE = "Site visits are currently open for interested buyers."

_SECTION = re.compile(r"^##\s+\d+\.\s+`(airen_(?:repose|palms|vara|garden|vrindavan)_\d+)`")
_HEADER_ROW = re.compile(r"\|\s*\*\*Header image\*\*\s*\|\s*(\S+)\s*\|")
_VARIABLES_ROW = re.compile(r"\|\s*\*\*Variables\*\*\s*\|(.+?)\|")
_VARIABLE_LABEL = re.compile(r"`\{\{(\d+)\}\}`\s*=\s*([^·|]+)")
_SAMPLE_BACKTICKED = re.compile(r"\*\*\{\{(\d+)\}\}\*\*\s*`([^`]+)`")
_SAMPLE_INLINE = re.compile(r"`\{\{(\d+)\}\}`\s*([^·\n]+)")
_PLACEHOLDER = re.compile(r"\{\{(\d+)\}\}")

_PERSON_NAMES = {"harshit", "rahul", "amit", "priya", "rohit", "neha"}
_PROJECT_HINT = re.compile(r"safal|akashneem|vrindavan|repose|palms|vara|garden", re.IGNORECASE)
_PLOT_HINT = re.compile(r"\bplot\b|\bbhk\b|\bvilla\b|sq\.?\s?(?:ft|yd)|\bsqft\b", re.IGNORECASE)
_LOCATION_HINT = re.compile(
    r"\b(indore|mhow|rau|hingoniya|khatri\s+khedi|piplya|malhar|bypass|nagar|enclave)\b",
    re.IGNORECASE,
)


def _sections(text: str) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {}
    current: str | None = None
    for line in text.splitlines():
        match = _SECTION.match(line.strip())
        if match:
            current = match.group(1)
            sections.setdefault(current, [])
            continue
        if current:
            sections[current].append(line)
    return sections


def _region(lines: list[str], heading: str) -> list[str]:
    """Lines under a `### COPY → ...` heading, up to the next COPY heading."""
    out: list[str] = []
    collecting = False
    for line in lines:
        stripped = line.strip()
        is_copy_heading = stripped.startswith("###") and "copy" in stripped.lower()
        if is_copy_heading:
            collecting = heading.lower() in stripped.lower()
            continue
        if collecting:
            out.append(line)
    return out


def _samples(lines: list[str]) -> dict[int, str]:
    text = "\n".join(_region(lines, "Meta sample values"))
    found: dict[int, str] = {}
    for index, value in _SAMPLE_BACKTICKED.findall(text):
        found[int(index)] = value.strip()
    for index, value in _SAMPLE_INLINE.findall(text):
        found.setdefault(int(index), value.strip().strip("`").strip())
    return found


def _labels(lines: list[str]) -> dict[int, str]:
    match = _VARIABLES_ROW.search("\n".join(lines))
    if not match:
        return {}
    return {
        int(index): label.strip().lower()
        for index, label in _VARIABLE_LABEL.findall(match.group(1))
    }


def _from_sample(index: int, sample: str) -> dict[str, Any]:
    value = sample.strip()
    if index == 1 or value.lower() in _PERSON_NAMES:
        return {"slot": "name"}
    words = value.split()
    sentence = value.endswith((".", "!", "?")) or len(words) > 7
    if not sentence and _PROJECT_HINT.search(value):
        return {"slot": "project"}
    # A plot slot is a short label such as "Residential Plot"; longer phrases that
    # merely mention plots are marketing copy for that specific template.
    if not sentence and len(words) <= 3 and "," not in value and _PLOT_HINT.search(value):
        return {"slot": "plot"}
    if not sentence and _LOCATION_HINT.search(value):
        return {"slot": "location"}
    return {"text": value}


def _from_label(label: str) -> dict[str, Any] | None:
    if "first name" in label:
        return {"slot": "name"}
    if "project name" in label:
        return {"slot": "project"}
    if "plot" in label:
        return {"slot": "plot"}
    if "location" in label:
        return {"slot": "location"}
    if "project update" in label or "visit availability" in label or "visit cta" in label:
        return {"text": VISIT_UPDATE}
    return None


def build_map(doc: Path | None = None) -> dict[str, dict[str, Any]]:
    text = (doc or DOC).read_text(encoding="utf-8")
    sections = _sections(text)
    out: dict[str, dict[str, Any]] = {}
    problems: list[str] = []

    for series in SERIES:
        for step in range(1, STEPS + 1):
            name = f"airen_{series}_{step}"
            lines = sections.get(name)
            if lines is None:
                problems.append(f"{name}: no section in doc")
                continue

            header_match = _HEADER_ROW.search("\n".join(lines))
            if not header_match:
                problems.append(f"{name}: no header image row")
                continue

            body = "\n".join(_region(lines, "Meta template body"))
            indexes = sorted({int(n) for n in _PLACEHOLDER.findall(body)})
            if indexes != list(range(1, len(indexes) + 1)) or not indexes:
                problems.append(f"{name}: body placeholders are not 1..n ({indexes})")
                continue

            samples = _samples(lines)
            labels = _labels(lines)
            params: list[dict[str, Any]] = []
            for index in indexes:
                if index in samples:
                    params.append(_from_sample(index, samples[index]))
                    continue
                fallback = _from_label(labels.get(index, ""))
                if fallback is None:
                    problems.append(
                        f"{name}: {{{{{index}}}}} has no sample value and no usable label"
                    )
                    params.append({"text": VISIT_UPDATE})
                    continue
                params.append(fallback)

            out[name] = {
                "header": header_match.group(1),
                "params": params,
                "series": series,
                "step": step,
            }

    if problems:
        raise ValueError("Airen template doc is not send-ready:\n- " + "\n- ".join(problems))
    return out


def main() -> None:
    template_map = build_map()
    shapes: dict[str, dict[str, list[int]]] = {}
    for entry in template_map.values():
        shape = ",".join(p.get("slot", "text") for p in entry["params"])
        shapes.setdefault(entry["series"], {}).setdefault(shape, []).append(entry["step"])
    print(json.dumps({"templates": len(template_map), "shapes": shapes}, indent=2))


if __name__ == "__main__":
    main()
