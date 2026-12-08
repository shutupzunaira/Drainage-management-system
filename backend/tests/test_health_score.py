"""Every deduction, combinations, clamp and the 4/5 and 7/8 boundaries."""

import pytest

from app.services.health_score import compute_health_score, status_for_score

CLEAN = dict(
    blockage=False,
    larvae=False,
    stagnation=False,
    smell=False,
    floating_waste=False,
    colour_abnormal=False,
    ph_value=7.0,
    turbidity="Clear",
)


def score(**overrides):
    return compute_health_score(**{**CLEAN, **overrides})


def test_clean_site_scores_ten_and_good():
    r = score()
    assert (r.score, r.status, r.deductions) == (10, "Good", ())


@pytest.mark.parametrize(
    "field,expected",
    [
        ("blockage", 7),
        ("larvae", 7),
        ("stagnation", 8),
        ("smell", 8),
        ("floating_waste", 9),
        ("colour_abnormal", 9),
    ],
)
def test_each_boolean_deduction(field, expected):
    assert score(**{field: True}).score == expected


@pytest.mark.parametrize("ph,expected", [(6.4, 9), (6.5, 10), (7.0, 10), (8.5, 10), (8.6, 9), (0.0, 9), (14.0, 9)])
def test_ph_deduction_edges(ph, expected):
    assert score(ph_value=ph).score == expected


@pytest.mark.parametrize("turbidity,expected", [("Clear", 10), ("Slightly turbid", 10), ("Very turbid", 9)])
def test_turbidity_deduction(turbidity, expected):
    assert score(turbidity=turbidity).score == expected


def test_combination():
    r = score(blockage=True, smell=True, floating_waste=True)  # 10-3-2-1
    assert r.score == 4 and r.status == "Poor"
    assert [d[0] for d in r.deductions] == ["blockage", "smell", "floating_waste"]


def test_everything_wrong_clamps_at_zero():
    r = score(
        blockage=True,
        larvae=True,
        stagnation=True,
        smell=True,
        floating_waste=True,
        colour_abnormal=True,
        ph_value=4.0,
        turbidity="Very turbid",
    )  # total deductions 14
    assert r.score == 0 and r.status == "Poor"
    assert sum(d[2] for d in r.deductions) == 14


@pytest.mark.parametrize(
    "value,status",
    [(10, "Good"), (8, "Good"), (7, "Moderate"), (5, "Moderate"), (4, "Poor"), (0, "Poor")],
)
def test_status_bands(value, status):
    assert status_for_score(value) == status


def test_boundary_8_vs_7():
    assert score(stagnation=True).status == "Good"  # 8
    assert score(blockage=True).status == "Moderate"  # 7


def test_boundary_5_vs_4():
    assert score(blockage=True, stagnation=True).status == "Moderate"  # 5
    assert score(blockage=True, stagnation=True, floating_waste=True).status == "Poor"  # 4


def test_decimal_ph_accepted():
    from decimal import Decimal

    assert score(ph_value=Decimal("8.5")).score == 10
