import json
from pathlib import Path

_RULES = json.loads(Path(__file__).with_name("rules.json").read_text(encoding="utf-8"))

H3_RESOLUTION: int = _RULES["h3Resolution"]
MIN_CLAIM_METERS: float = _RULES["minClaimMeters"]
MAX_GAP_METERS: float = _RULES["maxGapMeters"]
MAX_AREA_SPAN_DEG: float = _RULES["maxAreaSpanDeg"]
MAX_SPEED_MPS: float = _RULES["maxSpeedMps"]
MAX_UPLOAD_POINTS: int = _RULES["maxUploadPoints"]
LOOP_METERS: float = _RULES["loopMeters"]
