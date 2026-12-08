"""Health score rule from the approved design report (pure function, no I/O).

Start at 10, subtract the deductions below, clamp at 0.
8–10 Good, 5–7 Moderate, 0–4 Poor.
The TypeScript mirror lives in frontend/src/lib/score.ts and must stay in sync.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

MAX_SCORE = 10
PH_MIN = 6.5
PH_MAX = 8.5

# (field, label, points) in the order they are shown to users.
DEDUCTIONS: tuple[tuple[str, str, int], ...] = (
    ("blockage", "Drain blocked or water not flowing", 3),
    ("larvae", "Mosquito larvae seen", 3),
    ("stagnation", "Water standing more than a day", 2),
    ("smell", "Bad smell present", 2),
    ("floating_waste", "Plastic or garbage in water", 1),
    ("colour_abnormal", "Dark or unusual colour", 1),
    ("ph", "pH outside 6.5–8.5", 1),
    ("turbidity", "Very turbid", 1),
)


@dataclass(frozen=True)
class ScoreResult:
    score: int
    status: str
    deductions: tuple[tuple[str, str, int], ...]


def status_for_score(score: int) -> str:
    if score >= 8:
        return "Good"
    if score >= 5:
        return "Moderate"
    return "Poor"


def compute_health_score(
    *,
    blockage: bool,
    larvae: bool,
    stagnation: bool,
    smell: bool,
    floating_waste: bool,
    colour_abnormal: bool,
    ph_value: float | Decimal,
    turbidity: str,
) -> ScoreResult:
    ph = float(ph_value)
    triggered = {
        "blockage": bool(blockage),
        "larvae": bool(larvae),
        "stagnation": bool(stagnation),
        "smell": bool(smell),
        "floating_waste": bool(floating_waste),
        "colour_abnormal": bool(colour_abnormal),
        "ph": ph < PH_MIN or ph > PH_MAX,
        "turbidity": turbidity == "Very turbid",
    }
    applied = tuple(d for d in DEDUCTIONS if triggered[d[0]])
    score = max(0, MAX_SCORE - sum(points for _, _, points in applied))
    return ScoreResult(score=score, status=status_for_score(score), deductions=applied)
