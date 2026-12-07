import json
from datetime import datetime, timezone
from pathlib import Path

import pytest
from pydantic import ValidationError

from backend import rules, runs, territory
from backend.schemas import RunCreate

SHARED = json.loads((Path(__file__).parents[1] / "rules.json").read_text("utf-8"))


def test_backend_rules_are_read_from_the_shared_rules_file():
    assert (rules.H3_RESOLUTION, rules.MIN_CLAIM_METERS, rules.MAX_GAP_METERS, rules.MAX_AREA_SPAN_DEG,
            rules.MAX_SPEED_MPS, rules.MAX_UPLOAD_POINTS, rules.LOOP_METERS) == (
        SHARED["h3Resolution"], SHARED["minClaimMeters"], SHARED["maxGapMeters"], SHARED["maxAreaSpanDeg"],
        SHARED["maxSpeedMps"], SHARED["maxUploadPoints"], SHARED["loopMeters"])
    assert territory.H3_RESOLUTION == SHARED["h3Resolution"]
    assert territory.MIN_CLAIM_METERS == SHARED["minClaimMeters"]
    assert territory.MAX_GAP_METERS == SHARED["maxGapMeters"]
    assert territory.MAX_AREA_SPAN_DEG == SHARED["maxAreaSpanDeg"]
    assert runs.MAX_SPEED_MPS == SHARED["maxSpeedMps"]


@pytest.mark.parametrize("field", ["path", "speed_samples"])
def test_uploads_are_capped_at_the_shared_point_limit(field):
    def run(count: int) -> dict:
        items = [[35.0, 129.0]] * count if field == "path" else [{"elapsed_s": 0, "mps": 1}] * count
        return {
            "started_at": datetime(2026, 11, 10, tzinfo=timezone.utc), "ended_at": datetime(2026, 11, 10, 1, tzinfo=timezone.utc),
            "distance_m": 0, "duration_s": 60, "path": [], field: items,
        }

    RunCreate.model_validate(run(SHARED["maxUploadPoints"]))
    with pytest.raises(ValidationError):
        RunCreate.model_validate(run(SHARED["maxUploadPoints"] + 1))
