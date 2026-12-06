from collections import Counter
from datetime import datetime, timedelta, timezone

import h3
from sqlalchemy import update
from sqlalchemy.orm import Session

from backend import territory as territory_module
from backend.models import User
from backend.regions import REGIONS, region_of
from backend.territory import cells_along
from backend.tests.conftest import register_and_login
from backend.tests.test_territory import EAST, EAST_LONGER, post_run, territory

# EAST_LONGER에서 EAST 뒤쪽만 지나는 길(약 270m).
TAIL = [[35.1688, 129.1310], [35.1688, 129.1340]]
HAEUNDAE_BEACH = [[35.1587, 129.1590], [35.1587, 129.1630]]  # 약 360m
HAEUNDAE_SHORT = [[35.1630, 129.1590], [35.1630, 129.1610]]  # 약 180m
SEOUL_CITY_HALL = [[37.5663, 126.9760], [37.5663, 126.9800]]  # 약 350m


def ago(**delta) -> dict:
    start = datetime.now(timezone.utc) - timedelta(**delta)
    return {"started_at": start.isoformat(), "ended_at": (start + timedelta(minutes=10)).isoformat()}


def raids(client, headers):
    response = client.get("/api/users/me/territory/raids", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def set_user(engine, user_id, **values):
    with Session(engine) as db:
        db.execute(update(User).where(User.id == user_id).values(**values))
        db.commit()


def parse(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def test_raids_default_to_the_last_seven_days_and_skip_cells_i_hold(api):
    client, _ = api
    _, _, alice = register_and_login(client, "alice_01")
    _, _, bob = register_and_login(client, "bob_0001")
    _, _, carol = register_and_login(client, "carol_01")
    post_run(client, alice, EAST_LONGER, **ago(days=10))
    post_run(client, bob, EAST, **ago(days=9))
    # 8일 전에 빼앗긴 칸은 한 번도 확인하지 않았어도 보여주지 않습니다.
    assert raids(client, alice) == {"since": None, "total": 0, "cells": []}

    post_run(client, carol, TAIL, distance_m=250, **ago(days=1))
    alice_cells = set(cells_along(EAST_LONGER))
    taken = alice_cells & set(territory(client, carol)["cells"])
    assert taken
    body = raids(client, alice)
    assert body["since"] is None and body["total"] == len(taken)
    assert {cell["cell_id"] for cell in body["cells"]} == taken
    # 빼앗은 러너는 밝히지 않습니다.
    assert all(set(cell) == {"cell_id", "captured_at", "lat", "lng"} for cell in body["cells"])
    lat, lng = h3.cell_to_latlng(body["cells"][0]["cell_id"])
    assert (body["cells"][0]["lat"], body["cells"][0]["lng"]) == (lat, lng)

    # 되찾은 칸은 더 이상 빼앗긴 칸이 아닙니다.
    post_run(client, alice, TAIL, distance_m=250, **ago(hours=1))
    assert raids(client, alice)["total"] == 0
    assert client.get("/api/users/me/territory/raids").status_code == 401
    assert client.post("/api/users/me/territory/raids/seen").status_code == 401


def test_raids_start_after_the_last_check_and_checking_empties_them(api):
    client, engine = api
    alice_user, _, alice = register_and_login(client, "alice_01")
    _, _, bob = register_and_login(client, "bob_0001")
    _, _, carol = register_and_login(client, "carol_01")
    post_run(client, alice, EAST_LONGER, **ago(hours=5))
    post_run(client, bob, EAST, **ago(hours=3))
    post_run(client, carol, TAIL, distance_m=250, **ago(hours=1))
    lost = set(cells_along(EAST_LONGER)) - set(territory(client, alice)["cells"])
    body = raids(client, alice)
    assert body["total"] == len(lost) and {cell["cell_id"] for cell in body["cells"]} == lost
    order = [(parse(cell["captured_at"]), cell["cell_id"]) for cell in body["cells"]]
    assert order == sorted(order)

    seen = datetime.now(timezone.utc) - timedelta(hours=2)
    set_user(engine, alice_user["id"], territory_seen_at=seen)
    body = raids(client, alice)
    carol_taken = set(territory(client, carol)["cells"]) & lost
    assert parse(body["since"]) == seen
    assert {cell["cell_id"] for cell in body["cells"]} == carol_taken and body["total"] == len(carol_taken)

    assert client.post("/api/users/me/territory/raids/seen", headers=alice).status_code == 204
    body = raids(client, alice)
    assert parse(body["since"]) > seen
    assert body["total"] == 0 and body["cells"] == []


def test_raids_ignore_cells_taken_before_clearing(api):
    client, engine = api
    alice_user, _, alice = register_and_login(client, "alice_01")
    _, _, bob = register_and_login(client, "bob_0001")
    post_run(client, alice, EAST_LONGER, **ago(hours=5))
    post_run(client, bob, EAST, **ago(hours=3))
    set_user(engine, alice_user["id"], territory_cleared_at=datetime.now(timezone.utc) - timedelta(hours=2))
    assert raids(client, alice)["total"] == 0
    set_user(engine, alice_user["id"], territory_cleared_at=datetime.now(timezone.utc) - timedelta(hours=4))
    assert raids(client, alice)["total"] == len(set(cells_along(EAST)) & set(cells_along(EAST_LONGER)))


def test_raids_cap_cells_but_count_them_all(api, monkeypatch):
    client, _ = api
    _, _, alice = register_and_login(client, "alice_01")
    _, _, bob = register_and_login(client, "bob_0001")
    _, _, carol = register_and_login(client, "carol_01")
    post_run(client, alice, EAST_LONGER, **ago(hours=5))
    post_run(client, bob, EAST, **ago(hours=3))
    post_run(client, carol, TAIL, distance_m=250, **ago(hours=1))
    everything = raids(client, alice)
    assert everything["total"] > 2
    monkeypatch.setattr(territory_module, "RAIDS_LIMIT", 2)
    capped = raids(client, alice)
    assert capped["total"] == everything["total"]
    assert capped["cells"] == everything["cells"][:2]


def board(client, headers=None):
    response = client.get("/api/territory/board", headers=headers or {})
    assert response.status_code == 200, response.text
    return response.json()


def test_regions_follow_the_nearest_anchor():
    assert region_of(35.1587, 129.1604).name == "부산 해운대구"
    assert region_of(35.1577, 129.0592).name == "부산 부산진구"  # 서면
    assert region_of(37.5663, 126.9779).name == "서울"
    assert region_of(37.2636, 127.0286).name == "경기"  # 수원
    assert region_of(35.2285, 128.8894).name == "경남"  # 김해(부산 범위 안)
    assert region_of(35.8714, 128.6014).name == "대구"
    assert region_of(33.4996, 126.5312).name == "제주"
    assert len({region.id for region in REGIONS}) == len(REGIONS) == 33


def test_board_hides_leaders_from_guests_and_personalises_for_runners(api):
    client, _ = api
    _, _, alice = register_and_login(client, "alice_01")
    _, _, bob = register_and_login(client, "bob_0001")
    assert board(client)["total_cells"] == 0
    post_run(client, alice, HAEUNDAE_BEACH, distance_m=350)
    post_run(client, bob, HAEUNDAE_SHORT, distance_m=150)
    post_run(client, bob, SEOUL_CITY_HALL, distance_m=350)
    alice_cells = set(territory(client, alice)["cells"])
    bob_cells = set(territory(client, bob)["cells"])
    bob_haeundae = set(cells_along(HAEUNDAE_SHORT))
    assert alice_cells == set(cells_along(HAEUNDAE_BEACH)) and not alice_cells & bob_haeundae
    haeundae_cells = len(alice_cells) + len(bob_haeundae)

    # 새 러닝을 저장하면 담아 둔 집계를 버리고 다시 셉니다.
    guest = board(client)
    assert set(guest) == {"updated_at", "total_cells", "runners", "regions", "hexes"}
    assert guest["total_cells"] == len(alice_cells) + len(bob_cells) and guest["runners"] == 2
    regions = {region["id"]: region for region in guest["regions"]}
    assert len(regions) == 33
    assert [region["cells"] for region in guest["regions"]] == sorted((region["cells"] for region in guest["regions"]), reverse=True)
    assert regions["busan-haeundae"] == {
        "id": "busan-haeundae", "name": "부산 해운대구", "cells": haeundae_cells, "runners": 2, "leader": None, "mine": 0,
    }
    assert regions["seoul"]["cells"] == len(cells_along(SEOUL_CITY_HALL)) and regions["seoul"]["runners"] == 1
    assert all(region["leader"] is None and region["mine"] == 0 for region in guest["regions"])
    owned = Counter(h3.cell_to_parent(cell, 6) for cell in alice_cells | bob_cells)
    assert {hexagon["h3"]: hexagon["cells"] for hexagon in guest["hexes"]} == owned
    assert all(hexagon["mine"] == 0 for hexagon in guest["hexes"])
    assert board(client, {"Authorization": "Bearer not-a-real-token"}) == guest

    mine = board(client, alice)
    regions = {region["id"]: region for region in mine["regions"]}
    assert regions["busan-haeundae"]["leader"] == {
        "username": "alice_01", "cells": len(alice_cells), "share": round(len(alice_cells) / haeundae_cells, 4),
    }
    assert regions["busan-haeundae"]["mine"] == len(alice_cells)
    assert regions["seoul"]["leader"]["username"] == "bob_0001" and regions["seoul"]["leader"]["share"] == 1
    assert regions["seoul"]["mine"] == 0
    assert regions["jeju"]["leader"] is None and regions["jeju"]["cells"] == 0
    alice_hexes = Counter(h3.cell_to_parent(cell, 6) for cell in alice_cells)
    assert {hexagon["h3"]: hexagon["mine"] for hexagon in mine["hexes"] if hexagon["mine"]} == alice_hexes
