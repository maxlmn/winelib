"""Lieux-dits for your wines (lieux_dits.py): a cuvée named after a lieu-dit eligible for its appellation is linked to it
as its vineyard, every vintage; a name found in several villages is the user's to choose; a lieu-dit that's only part
of the name isn't one ("Bonnes Blanches" isn't "Les Blanches"). The store is faked: four lieux-dits."""
import json

import numpy as np

import geo
import lieux_dits as ld
from db import Appellation, Producer, Region, Wine

STORE = [  # store id, name, details
    ("49060:le-bourg", "Le Bourg", {"commune_name": "Bellevigne-les-Chateaux", "aocs": "Saumur-Champigny; Saumur", "vines": 0.5}),
    ("49373:le-bourg", "Le Bourg", {"commune_name": "Varrains", "aocs": "Saumur-Champigny; Saumur", "vines": 0.2}),
    ("49060:les-poyeux", "Les Poyeux", {"commune_name": "Bellevigne-les-Chateaux", "aocs": "Saumur-Champigny; Saumur", "vines": 0.9}),
    ("49002:les-blanches", "Les Blanches", {"commune_name": "Allonnes", "aocs": "Anjou", "vines": 0.8}),
]


def fake_store():
    return ([s for s, _, _ in STORE], [n for _, n, _ in STORE], [json.dumps(d) for *_, d in STORE],
            ['{"type":"Point","coordinates":[0,0]}'] * len(STORE), np.zeros((len(STORE), 4)))


def seed(s):
    loire = Region(name="Loire", country="France")
    sc = Appellation(name="Saumur-Champigny", region_obj=loire)
    anjou = Appellation(name="Anjou", region_obj=loire)
    rougeard = Producer(name="Clos Rougeard", region_obj=loire)
    belargus = Producer(name="Domaine Belargus", region_obj=loire)
    s.add_all([loire, sc, anjou, rougeard, belargus,
               Wine(producer=rougeard, cuvee="Le Bourg", vintage="2016", type="Red", appellation=sc, region_obj=loire),
               Wine(producer=rougeard, cuvee="Le Bourg", vintage="2017", type="Red", appellation=sc, region_obj=loire),
               Wine(producer=rougeard, cuvee="Les Poyeux", vintage="2018", type="Red", appellation=sc, region_obj=loire),
               Wine(producer=rougeard, cuvee="Les Poyeux", vintage="2019", type="Red", appellation=sc, region_obj=loire),
               Wine(producer=belargus, cuvee="Bonnes Blanches", vintage="2020", type="White", appellation=anjou, region_obj=loire)])


def test_names_and_spans():
    assert ld.core(ld.words("Les Poyeux")) == ["poyeux"]
    assert ld.span("La Vigne Cendrée", "La Vigne Cendree") == "La Vigne Cendrée"  # the label's accents
    assert ld.span("Clos des Carmes", "Les Carmes") is None and ld.span("Le Bourg", "Le Bourg") == "Le Bourg"
    assert ld._matches(ld.words("Clos des Carmes"), ld.words("Les Carmes"), ["carmes"]) == 1  # the rest is generic
    assert ld._matches(ld.words("Bonnes Blanches"), ld.words("Les Blanches"), ["blanches"]) == 0  # only part of it


def test_preview_pick_and_link(client, monkeypatch):
    monkeypatch.setattr(geo, "_lieux_dits", fake_store)

    def run(**body):
        from conftest import wait_job
        client.post("/api/maintenance/lieux_dits", json=body)
        return wait_job(client)

    job = run(commit=False)
    picks = {it["pick"]["key"].split("=")[1]: it["pick"]["on"] for it in job["result"]["items"]}
    # Les Poyeux: sure; Le Bourg: in two villages, the user's to choose; Bonnes Blanches: not Les Blanches
    assert picks == {"49060:les-poyeux": True, "49060:le-bourg": False, "49373:le-bourg": False}
    keys = [it["pick"]["key"] for it in job["result"]["items"] if it["pick"]["key"].endswith(("les-poyeux", "49060:le-bourg"))]
    job = run(commit=True, keys=keys)
    assert job["status"] == "done", job
    assert "2 cuvées linked" in job["result"]["summary"]

    poyeux = next(r["id"] for r in client.get("/api/search", params={"q": "poyeux 2019"}).json()["results"] if r["kind"] == "wine")
    w = client.get(f"/api/wines/{poyeux}").json()
    assert w["vineyard"]["label"].endswith("Les Poyeux")
    v = client.get(f"/api/vineyards/{w['vineyard']['id']}").json()
    assert (v["name"], v["village"]) == ("Les Poyeux", "Bellevigne-les-Chateaux")
    assert v["lieu_dit"] == {"name": "Les Poyeux", "village": "Bellevigne-les-Chateaux", "aocs": ["Saumur-Champigny", "Saumur"], "vines": 0.9}
    assert len(v["wines"][0]["vintages"]) == 2  # both vintages

    # Linked cuvées aren't offered again
    left = {it["pick"]["key"] for it in run(commit=False)["result"]["items"]}
    assert not any(k.endswith(("les-poyeux", "le-bourg")) for k in left)


def test_from_the_map(client, monkeypatch):
    """A lieu-dit clicked on a wine's map: the wine's vineyard, and its cuvée's other vintages without one."""
    monkeypatch.setattr(geo, "_lieux_dits", fake_store)
    wine = lambda q: next(r["id"] for r in client.get("/api/search", params={"q": q}).json()["results"] if r["kind"] == "wine")  # noqa: E731
    r = client.post(f"/api/wines/{wine('bonnes blanches 2020')}/lieu-dit", json={"lieu_dit": "lieu_dit:49002:les-blanches"})
    assert r.status_code == 200 and r.json()["name"] == "Les Blanches" and r.json()["wines"] == 1
    assert client.get(f"/api/vineyards/{r.json()['vineyard_id']}").json()["lieu_dit"]["village"] == "Allonnes"
    assert client.post(f"/api/wines/{wine('bonnes blanches 2020')}/lieu-dit", json={"lieu_dit": "nowhere"}).status_code == 404


def test_on_a_vineyards_map(client, monkeypatch):
    """A lieu-dit clicked on a vineyard's map: its outline (its wines keep it); not one another vineyard is already."""
    monkeypatch.setattr(geo, "_lieux_dits", fake_store)
    wine = lambda q: next(r["id"] for r in client.get("/api/search", params={"q": q}).json()["results"] if r["kind"] == "wine")  # noqa: E731
    v = client.post(f"/api/wines/{wine('bonnes blanches 2020')}/lieu-dit", json={"lieu_dit": "49002:les-blanches"}).json()["vineyard_id"]
    r = client.post(f"/api/vineyards/{v}/lieu-dit", json={"lieu_dit": "lieu_dit:49060:les-poyeux"})
    assert r.status_code == 200, r.text
    after = client.get(f"/api/vineyards/{v}").json()
    assert after["lieu_dit"]["name"] == "Les Poyeux" and not after["drawn"]
    assert after["name"] == "Les Blanches" and after["village"] == "Allonnes"  # its own name and village stay
    assert len(after["wines"]) == 1
    client.post(f"/api/wines/{wine('le bourg 2016')}/lieu-dit", json={"lieu_dit": "49060:le-bourg"})
    taken = client.post(f"/api/vineyards/{v}/lieu-dit", json={"lieu_dit": "49060:le-bourg"})
    assert taken.status_code == 409 and "Le Bourg" in taken.json()["detail"]
    assert client.post(f"/api/vineyards/{v}/lieu-dit", json={"lieu_dit": "nowhere"}).status_code == 404


def test_in_the_wine_form(client, monkeypatch):
    """The vineyard field finds the store's lieux-dits too; one picked becomes a vineyard when the wine is saved."""
    monkeypatch.setattr(geo, "_lieux_dits", fake_store)
    rows = client.get("/api/lookups/vineyards", params={"q": "bourg"}).json()
    varrains = next(r for r in rows if r.get("ref") == "lieu_dit:49373:le-bourg")
    assert varrains["name"] == "Le Bourg · Varrains (lieu-dit)" and varrains["id"] < 0
    producer = client.get("/api/lookups/producers", params={"q": "rougeard"}).json()[0]["id"]
    r = client.post("/api/wines", json={"producer": producer, "cuvee": "Varrains", "vintage": "2020", "type": "Red",
                                        "vineyard": varrains["ref"]})
    assert r.status_code == 201, r.text
    w = client.get(f"/api/wines/{r.json()['id']}").json()
    assert w["vineyard"]["name"] == "Le Bourg" and "Varrains" in w["vineyard"]["label"]
    # now a vineyard: found as one, no longer offered as a lieu-dit
    again = client.get("/api/lookups/vineyards", params={"q": "bourg"}).json()
    assert not any(x.get("ref") == "lieu_dit:49373:le-bourg" for x in again)



def test_lieu_dit_search(client, monkeypatch):
    """Find a lieu-dit by name (its wine's Add its vineyard, a vineyard's outline): its village and AOCs, the vineyard
    it already is"""
    monkeypatch.setattr(geo, "_lieux_dits", fake_store)
    assert client.get("/api/lookups/lieux-dits", params={"q": "bo"}).json() == []  # 3 letters at least
    rows = client.get("/api/lookups/lieux-dits", params={"q": "bourg"}).json()
    varrains = next(r for r in rows if r["ref"] == "lieu_dit:49373:le-bourg")
    assert varrains["name"] == "Le Bourg" and varrains["village"] == "Varrains" and varrains["mine"] is None
    wine = next(r["id"] for r in client.get("/api/search", params={"q": "le bourg 2016"}).json()["results"] if r["kind"] == "wine")
    w = client.post(f"/api/wines/{wine}/lieu-dit", json={"lieu_dit": varrains["ref"]}).json()
    again = next(r for r in client.get("/api/lookups/lieux-dits", params={"q": "bourg"}).json() if r["ref"] == varrains["ref"])
    assert again["mine"] == w["vineyard_id"]
    one = client.get("/api/lookups/lieu-dit", params={"ref": varrains["ref"]}).json()
    assert (one["name"], one["village"], one["geometry"]["type"]) == ("Le Bourg", "Varrains", "Point")
    assert client.get("/api/lookups/lieu-dit", params={"ref": "lieu_dit:nowhere"}).status_code == 404


MORE = [  # a few more, for the less sure matches
    ("21146:la-boudriotte", "La Boudriotte", {"commune_name": "Chassagne-Montrachet", "aocs": "Chassagne-Montrachet", "vines": 0.9}),
    ("26347:les-greffieux", "Les Greffieux", {"commune_name": "Tain l Hermitage", "aocs": "Crozes-Hermitage", "vines": 0.9}),
    ("49060:la-peyanne", "La Peyanne", {"commune_name": "Courchamps", "aocs": "Saumur", "vines": 0.9}),
    ("49060:les-roches", "Les Roches", {"commune_name": "Courchamps", "aocs": "Saumur", "vines": 0.9}),
    ("51367:rose", "Rosé", {"commune_name": "Le Mesnil sur Oger", "aocs": "Champagne", "vines": 0.9}),
    ("49060:les-blanches", "Les Blanches", {"commune_name": "Courchamps", "aocs": "Saumur", "vines": 0.9}),
]


def test_less_sure_matches(client, monkeypatch):
    """A premier cru's lieu-dit by its village appellation's name; one of the producer's village the cadastre puts in
    another appellation; one with other words around it, but not a common word ("Montée des Roches"): all to check,
    never ticked. A colour's name is the wine's: "Rosé" isn't a rosé's lieu-dit, "Les Blanches" is a red's only."""
    import db
    from main import app
    session = next(app.dependency_overrides[db.get_session]())
    store = STORE + MORE
    monkeypatch.setattr(geo, "_lieux_dits", lambda: (
        [s for s, _, _ in store], [n for _, n, _ in store], [json.dumps(d) for *_, d in store],
        ['{"type":"Point","coordinates":[0,0]}'] * len(store), np.zeros((len(store), 4))))
    fr = Region(name="France", country="France")
    apps = {n: Appellation(name=n, region_obj=fr) for n in ("Chassagne-Montrachet Premier Cru", "Hermitage", "Saumur", "Champagne")}
    chave = Producer(name="Chave", village="Tain-l'Hermitage", region_obj=fr)
    other = Producer(name="Domaine", region_obj=fr)
    wines = {cuvee: Wine(producer=chave if app == "Hermitage" else other, cuvee=cuvee, vintage="2020", type=t,
                         appellation=apps[app], region_obj=fr)
             for cuvee, app, t in [("La Boudriotte", "Chassagne-Montrachet Premier Cru", "White"),
                                   ("Les Greffieux", "Hermitage", "Red"), ("La Peyanne Fût 3", "Saumur", "White"),
                                   ("La Peyanne Cuvée Lou", "Saumur", "White"), ("Montée des Roches", "Saumur", "Red"),
                                   ("Brut Rosé", "Champagne", "Bubbles Rose"), ("Les Blanches", "Saumur", "Red"),
                                   ("Blanches", "Saumur", "White")]}
    session.add_all(wines.values())
    session.flush()
    found = {wines_[0].cuvee: (options[0][1], options[0][2].get("loose"), ld.sure(options)) for wines_, options in ld.candidates(session)
             if wines_[0].producer.name in ("Chave", "Domaine")}
    assert found == {
        "La Boudriotte": ("La Boudriotte", None, True),
        "Les Greffieux": ("Les Greffieux", "in the producer's village", False),
        "La Peyanne Fût 3": ("La Peyanne", None, True),  # a barrel's number says nothing of the place
        "La Peyanne Cuvée Lou": ("La Peyanne", "other words around it", False),
        "Les Blanches": ("Les Blanches", None, True),  # a red's
    }


def test_plurals():
    """A label's plural is the cadastre's singular, and back"""
    from lieux_dits import _matches, span, words, core
    name = words("Chétillon")
    assert _matches(words("Les Chétillons"), name, core(name)) == 2
    assert span("Cuvée Les Chétillons", "Chetillon") == "Chétillons"
    name = words("Les Noues")
    assert _matches(words("La Noue"), name, core(name)) == 1


def test_suggestion_on_its_map(client, monkeypatch):
    """A suggestion's map before it's linked: the wine's appellation, the lieu-dit as its vineyard."""
    monkeypatch.setattr(geo, "_lieux_dits", fake_store)
    wine = next(r["id"] for r in client.get("/api/search", params={"q": "bonnes blanches 2020"}).json()["results"] if r["kind"] == "wine")
    r = client.get(f"/api/wines/{wine}/shapes", params={"lieu_dit": "49002:les-blanches"})
    assert r.status_code == 200, r.text
    vines = r.json()["vineyards"]["features"]
    assert [f["properties"]["name"] for f in vines] == ["Les Blanches"] and vines[0]["properties"]["village"] == "Allonnes"
    assert client.get(f"/api/wines/{wine}/shapes", params={"lieu_dit": "nowhere"}).status_code == 404


def test_the_lieux_dits_a_vineyard_lies_in(monkeypatch):
    """A vineyard's outline against the lieux-dits: the ones holding a fair share of it, the largest first, with
    their facts; a sliver isn't named; a lieu-dit vineyard is one itself (none)."""
    from shapely.geometry import box, mapping
    poyeux, bourg = box(0, 0, 1, 1), box(1, 0, 2, 1)
    store = STORE[:2] + [STORE[2]]  # Le Bourg (Bellevigne), Le Bourg (Varrains), Les Poyeux
    shapes = [json.dumps(mapping(g)) for g in (bourg, box(5, 5, 6, 6), poyeux)]
    monkeypatch.setattr(geo, "_lieux_dits", lambda: ([s for s, _, _ in store], [n for _, n, _ in store],
                                                     [json.dumps(d) for *_, d in store], shapes, np.zeros((3, 4))))
    monkeypatch.setattr(geo, "outline", lambda session, boundary: box(0.3, 0, 1.1, 1))  # 7/8 Poyeux, 1/8 Bourg
    ld._tree.cache_clear()
    ld._store_containing.cache_clear()
    try:
        (found,) = ld.containing(None, "vineyard:x:1")
        assert (found["name"], found["village"], found["vines"]) == ("Les Poyeux", "Bellevigne-les-Chateaux", 0.9)
        assert abs(found["share"] - 0.875) < 0.01
        assert found["aocs"] == ["Saumur-Champigny", "Saumur"]
        assert ld.containing(None, "lieu_dit:49060:les-poyeux") == []
    finally:
        ld._tree.cache_clear()
        ld._store_containing.cache_clear()


def test_a_wine_takes_one_of_your_vineyards(client, monkeypatch):
    """The wine page's "Change its vineyard": a vineyard you have, on the wine and its cuvée's other vintages"""
    monkeypatch.setattr(geo, "_lieux_dits", fake_store)

    def wine(q):
        return next(x["id"] for x in client.get("/api/search", params={"q": q}).json()["results"] if x["kind"] == "wine")
    vid = client.post(f"/api/wines/{wine('bonnes blanches 2020')}/lieu-dit", json={"lieu_dit": "49002:les-blanches"}).json()["vineyard_id"]
    out = client.post(f"/api/wines/{wine('poyeux 2019')}/vineyard", json={"vineyard_id": vid}).json()
    assert out["vineyard_id"] == vid and out["wines"] == 2  # both vintages of Les Poyeux
    assert client.get(f"/api/wines/{wine('poyeux 2018')}").json()["vineyard"]["id"] == vid
    assert client.post(f"/api/wines/{wine('poyeux 2019')}/vineyard", json={"vineyard_id": 999999}).status_code == 404
