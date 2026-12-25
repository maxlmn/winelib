"""A case split over two places (POST /api/bottles/N/move): the moved bottles keep their purchase and market price, and
moved back they join the rest again."""
from datetime import date

from db import Bottle, Producer, TastingNote, Wine


def seed(s):
    w = Wine(producer=Producer(name="Domaine Huet"), cuvee="Le Mont Sec", vintage="2019", type="White")
    s.add(w)
    s.flush()
    case = dict(wine_id=w.id, location="Octavian", currency="EUR", vendor="BI", purchase_date=date(2024, 5, 1))
    s.add_all([Bottle(id=1, qty=6, price=40, last_price=55, last_price_source="Bordeaux Index", **case),
               Bottle(id=2, qty=3, price=48, **case), Bottle(id=3, qty=2, price=30, **case)])
    s.flush()
    s.add(TastingNote(bottle_id=3, date=date(2026, 9, 1)))


def move(client, bid, qty, location):
    return client.post(f"/api/bottles/{bid}/move", json={"qty": qty, "location": location})


def lines(client):
    return {b["bottle_id"]: (b["location"], b["qty"]) for b in client.get("/api/wines/1").json()["cellar"]}


def test_split_and_put_together_again(client):
    r = move(client, 1, 2, " H1 ").json()
    new = r["id"]
    assert (r["qty"], r["left"]) == (2, 4)
    before, after = (client.get(f"/api/forms/bottles/{i}").json() for i in (1, new))
    assert (before["location"], before["qty"], after["location"], after["qty"]) == ("Octavian", 4, "H1", 2)
    for f in ("price", "currency", "vendor", "purchase_date", "bottle_size", "last_price", "last_price_source"):
        assert before[f] == after[f], f
    # more of the same purchase join them; another purchase of the wine doesn't
    assert move(client, 1, 1, "H1").json() == {"id": new, "wine_id": 1, "qty": 3, "left": 3}
    other = move(client, 2, 1, "H1").json()["id"]
    assert other != new
    # moved back: one case again
    assert move(client, new, 3, "Octavian").json() == {"id": 1, "wine_id": 1, "qty": 6, "left": 0}
    assert client.get(f"/api/bottles/{new}").status_code == 404


def test_all_of_them_moved(client):
    assert move(client, 1, 6, "H2").json()["id"] == 1  # nothing to join: the same line, elsewhere
    assert lines(client)[1] == ("H2", 6)
    # a line with a tasting keeps it, even when the same purchase is there already
    part = move(client, 3, 1, "H3").json()["id"]
    assert move(client, 3, 1, "H3").json()["id"] == 3
    assert part != 3 and [t["date"] for t in client.get("/api/bottles/3").json()["drunk"]] == ["2026-09-01"]


def test_refused(client):
    assert move(client, 1, 7, "H1").status_code == 409  # more than there are
    assert move(client, 1, 1, "Octavian").status_code == 409  # already there
    assert move(client, 1, 0, "H1").status_code == 422
    assert move(client, 1, 1, "  ").status_code == 422
    assert move(client, 99, 1, "H1").status_code == 404
