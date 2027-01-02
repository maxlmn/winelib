"""Occasion photos: upload, replace, remove, validation, where they show up, and resized copies."""
import io
import os
from datetime import date

import pytest
from PIL import Image

import photos
from db import Bottle, Place, Producer, Region, TastingNote, Wine

DAY = "2024-03-01"
JPEG, PNG = b"\xff\xd8\xff fake jpeg", b"\x89PNG fake png"
IMMUTABLE = "public, max-age=31536000, immutable"


def seed(s):
    wine = Wine(producer=Producer(name="Clos Rougeard"), cuvee="Le Bourg", vintage="2016", region_obj=Region(name="Loire"))
    odette = Place(name="Odette", city="Singapore")
    s.add(TastingNote(bottle=Bottle(wine=wine, qty=0, location="Consumed"), place=odette, location="Odette",
                      date=date(2024, 3, 1)))


@pytest.fixture(autouse=True)
def photo_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(photos, "PHOTOS_DIR", str(tmp_path / "images"))
    monkeypatch.setattr(photos, "THUMBS_DIR", str(tmp_path / "thumbs"))
    return tmp_path / "images"


@pytest.fixture
def thumbs_dir(tmp_path):
    return tmp_path / "thumbs"


def put(client, data, content_type="image/jpeg", place="Odette", day=DAY):
    return client.put("/api/photos", params={"place": place, "date": day}, content=data, headers={"content-type": content_type})


def url(client, place="Odette"):
    return client.get("/api/photos", params={"place": place, "date": DAY}).json()["url"]


def image(w, h, fmt="JPEG", color="red", orientation=None):
    """A real image file; `orientation` sets the EXIF tag phones write instead of rotating the pixels."""
    buf = io.BytesIO()
    exif = Image.Exif()
    if orientation:
        exif[0x0112] = orientation
    Image.new("RGB", (w, h), color).save(buf, fmt, exif=exif)
    return buf.getvalue()


def fetch(client, src, size):
    res = client.get(f"{src}&size={size}")
    assert res.status_code == 200
    return Image.open(io.BytesIO(res.content))


def test_upload_replace_and_remove(client, photo_dir):
    assert client.get("/api/photos", params={"place": "Odette", "date": DAY}).json() == {"url": None}

    assert put(client, JPEG).json()["url"].startswith(f"/api/tastings/photos/Odette_{DAY}.jpg?v=")
    assert (photo_dir / f"Odette_{DAY}.jpg").read_bytes() == JPEG
    assert client.get(f"/api/tastings/photos/Odette_{DAY}.jpg").content == JPEG

    # A new photo in another format replaces the old one, matched case-insensitively
    put(client, PNG, "image/png", place="ODETTE")
    assert sorted(p.name for p in photo_dir.iterdir()) == [f"ODETTE_{DAY}.png"]
    assert f"ODETTE_{DAY}.png?v=" in url(client, "odette")

    assert client.delete("/api/photos", params={"place": "Odette", "date": DAY}).json() == {"deleted": True}
    assert list(photo_dir.iterdir()) == []
    assert client.delete("/api/photos", params={"place": "Odette", "date": DAY}).json() == {"deleted": False}


def test_validation(client, photo_dir, monkeypatch):
    assert put(client, b"<svg onload=alert(1)>", "image/svg+xml").status_code == 415
    assert put(client, b"text", "text/plain").status_code == 415
    assert put(client, b"").status_code == 422
    assert put(client, JPEG, place="  ").status_code == 422
    monkeypatch.setattr(photos, "MAX_UPLOAD", 4)
    assert put(client, JPEG).status_code == 413
    assert not photo_dir.exists() or not any(photo_dir.iterdir())


def test_place_names_cannot_escape_the_folder(client, photo_dir):
    put(client, JPEG, place="../../etc/Le Clos")
    assert [p.name for p in photo_dir.iterdir()] == [f"..-..-etc-Le Clos_{DAY}.jpg"]


def test_photos_show_on_tastings_and_detail_pages(client, photo_dir):
    src = put(client, JPEG).json()["url"]
    assert src == f"/api/tastings/photos/Odette_{DAY}.jpg?v={(photo_dir / f'Odette_{DAY}.jpg').stat().st_mtime_ns // 1_000_000}"
    journal = client.get("/api/tastings").json()
    assert journal["photos"] == {f"odette_{DAY}": src}
    tasting = journal["tastings"][0]
    assert client.get(f"/api/tastings/{tasting['id']}").json()["photo"] == src
    assert client.get(f"/api/wines/{tasting['wine_id']}").json()["tastings"][0]["photo"] == src
    assert client.get(f"/api/places/{tasting['place_id']}").json()["tastings"][0]["photo"] == src


def test_thumbnails_are_resized_and_cached(client, thumbs_dir, monkeypatch):
    src = put(client, image(4000, 3000)).json()["url"]
    for size, box in (("thumb", 480), ("large", 1600)):
        res = client.get(f"{src}&size={size}")
        assert res.headers["content-type"] == "image/jpeg"
        assert res.headers["cache-control"] == IMMUTABLE
        assert Image.open(io.BytesIO(res.content)).size == (box, box * 3 // 4)
    assert len(list(thumbs_dir.iterdir())) == 2

    # Later requests come from the cache: nothing is decoded or encoded again (else the original would be served)
    def boom(*args, **kwargs):
        raise AssertionError("re-encoded")
    with monkeypatch.context() as m:
        m.setattr(Image, "open", boom)
        res = client.get(f"{src}&size=thumb")
    assert res.status_code == 200 and Image.open(io.BytesIO(res.content)).size == (480, 360)

    # Small images are never enlarged; PNGs become JPEGs too; unknown sizes are refused
    put(client, image(300, 200, "PNG"), "image/png")
    small = fetch(client, url(client), "large")
    assert (small.format, small.size) == ("JPEG", (300, 200))
    assert client.get(f"{url(client)}&size=huge").status_code == 422


def test_exif_orientation_is_applied(client):
    put(client, image(800, 600, orientation=6))  # landscape pixels, tagged "rotate 90°": a portrait photo
    assert fetch(client, url(client), "thumb").size == (360, 480)


def test_replaced_photo_gets_fresh_thumbnails(client, photo_dir, thumbs_dir):
    put(client, image(1000, 1000, color="red"))
    first = url(client)
    assert fetch(client, first, "thumb").getpixel((10, 10))[0] > 200
    os.utime(photo_dir / f"Odette_{DAY}.jpg", ns=(10**18, 10**18))  # the replacement's mtime surely differs

    put(client, image(1000, 1000, color="blue"))
    assert list(thumbs_dir.iterdir()) == []  # the old copies went with the old photo
    second = url(client)
    assert second != first
    assert fetch(client, second, "thumb").getpixel((10, 10))[2] > 200

    # Also when the file is changed behind the API's back (copied in by hand): new size, new key
    (photo_dir / f"Odette_{DAY}.jpg").write_bytes(image(1000, 900, color="lime"))
    assert fetch(client, second, "thumb").size == (480, 432)

    client.delete("/api/photos", params={"place": "Odette", "date": DAY})
    assert list(thumbs_dir.iterdir()) == []


def test_unreadable_images_fall_back_to_the_original(client, photo_dir):
    put(client, JPEG)  # not really a JPEG
    res = client.get(f"{url(client)}&size=thumb")
    assert (res.status_code, res.content, res.headers["cache-control"]) == (200, JPEG, IMMUTABLE)
    (photo_dir / "Logo_2024-01-01.svg").write_text("<svg/>")
    assert client.get("/api/tastings/photos/Logo_2024-01-01.svg", params={"size": "thumb"}).text == "<svg/>"


def test_paths_outside_the_folder_are_refused(client, tmp_path):
    put(client, image(100, 100))
    (tmp_path / "secret.jpg").write_bytes(image(100, 100))
    for name in ("..%2Fsecret.jpg", "%2E%2E%2Fsecret.jpg", "..%5Csecret.jpg", f"Odette_{DAY}.txt"):
        assert client.get(f"/api/tastings/photos/{name}", params={"size": "thumb"}).status_code == 404
    # Unversioned URLs aren't cached for good
    assert "cache-control" not in client.get(f"/api/tastings/photos/Odette_{DAY}.jpg").headers


def test_photos_follow_a_renamed_place(client, photo_dir):
    """Renaming a place in its form renames its photos ("<place>_<date>"), so they keep showing."""
    assert put(client, JPEG).status_code == 200
    tasting = client.get("/api/tastings").json()["tastings"][0]
    pid = tasting["place_id"]
    assert client.put(f"/api/places/{pid}", json={"name": "Odette (Singapore)", "city": "Singapore"}).status_code == 200
    assert sorted(os.listdir(photo_dir)) == [f"Odette (Singapore)_{DAY}.jpg"]
    assert url(client, "Odette (Singapore)") and not url(client, "Odette")
    assert client.get(f"/api/tastings/{tasting['id']}").json()["photo"]  # still on the tasting
    client.put(f"/api/places/{pid}", json={"name": "Odette", "city": "Singapore"})  # as the other tests expect


def test_rename_keeps_a_photo_already_there(photo_dir):
    os.makedirs(photo_dir)
    for name in (f"A_{DAY}.jpg", f"B_{DAY}.png", "A_notes.jpg", f"AB_{DAY}.jpg"):
        (photo_dir / name).write_bytes(JPEG)
    assert photos.rename_place("A", "B") == 0  # B already has that day's photo
    assert photos.rename_place("a", "C") == 1  # matched case-insensitively; AB_ and A_notes aren't A's
    assert sorted(os.listdir(photo_dir)) == ["AB_2024-03-01.jpg", "A_notes.jpg", f"B_{DAY}.png", f"C_{DAY}.jpg"]


# --- Wine labels ---------------------------------------------------------------------------------------------

def wine_id(client):
    return client.get("/api/search", params={"q": "Rougeard"}).json()["results"][0]["id"]


def test_a_wines_label_uploaded_replaced_and_removed(client, photo_dir):
    wid = wine_id(client)
    assert client.get(f"/api/wines/{wid}").json()["label"] is None
    res = client.put(f"/api/wines/{wid}/label", content=JPEG, headers={"content-type": "image/jpeg"})
    assert res.json()["url"].startswith(f"/api/tastings/photos/wine-label-{wid}.jpg?v=")
    label = client.get(f"/api/wines/{wid}").json()["label"]
    assert label["url"].startswith(f"/api/tastings/photos/wine-label-{wid}.jpg") and label["from_vintage"] is None
    # an SVG in its place: the photo gone, and opened on its own it runs nothing
    client.put(f"/api/wines/{wid}/label", content=b"<svg xmlns='http://www.w3.org/2000/svg'/>", headers={"content-type": "image/svg+xml"})
    assert sorted(p.name for p in photo_dir.iterdir()) == [f"wine-label-{wid}.svg"]
    assert "sandbox" in client.get(f"/api/tastings/photos/wine-label-{wid}.svg").headers["content-security-policy"]
    assert client.delete(f"/api/wines/{wid}/label").json() == {"deleted": True}
    assert client.get(f"/api/wines/{wid}").json()["label"] is None


def test_label_validation(client):
    wid = wine_id(client)
    assert client.put(f"/api/wines/{wid}/label", content=b"GIF89a", headers={"content-type": "image/gif"}).status_code == 415
    assert client.put(f"/api/wines/{wid}/label", content=b"", headers={"content-type": "image/png"}).status_code == 422
    assert client.put("/api/wines/99999/label", content=PNG, headers={"content-type": "image/png"}).status_code == 404


def test_another_vintages_label_the_nearest(photo_dir):
    from types import SimpleNamespace
    from routers.details import _label
    family = [SimpleNamespace(id=i, vintage=v, disgorgement_date=None) for i, v in ((1, "2016"), (2, "2010"), (3, "2018"))]
    photo_dir.mkdir()
    for i in (2, 3):
        (photo_dir / f"wine-label-{i}.png").write_bytes(PNG)
    assert _label(family[0], family)["from_vintage"] == "2018"  # 2 years away, not 6
    (photo_dir / "wine-label-1.png").write_bytes(PNG)
    assert _label(family[0], family)["from_vintage"] is None


def test_a_producers_wine_list_shows_each_different_label_once(client, photo_dir):
    from db import Wine as W
    wid = wine_id(client)
    with client.app.dependency_overrides[__import__("db").get_session]().__next__() as s:
        w = s.get(W, wid)
        s.add(W(producer_id=w.producer_id, cuvee=w.cuvee, vintage="2017", region_id=w.region_id))
        s.add(W(producer_id=w.producer_id, cuvee=w.cuvee, vintage="2018", region_id=w.region_id))
        s.commit()
        ids = {x.vintage: x.id for x in s.query(W).filter(W.producer_id == w.producer_id)}
        producer = w.producer_id
    for vintage, data in (("2016", JPEG), ("2017", JPEG), ("2018", PNG)):
        client.put(f"/api/wines/{ids[vintage]}/label", content=data, headers={"content-type": "image/jpeg"})
    labels = next(f for f in client.get(f"/api/producers/{producer}").json()["wines"] if f["cuvee"] == "Le Bourg")["labels"]
    assert [l["vintages"] for l in labels] == [["2018"], ["2017", "2016"]]  # the same image for 2016 and 2017: once


def test_a_producers_cellar_and_history_get_each_wines_label(client, photo_dir):
    from db import Wine as W
    wid = wine_id(client)
    with client.app.dependency_overrides[__import__("db").get_session]().__next__() as s:
        w = s.get(W, wid)
        s.add(W(producer_id=w.producer_id, cuvee=w.cuvee, vintage="2019", region_id=w.region_id))
        s.commit()
        ids = {x.vintage: x.id for x in s.query(W).filter(W.producer_id == w.producer_id)}
        producer = w.producer_id
    client.put(f"/api/wines/{ids['2016']}/label", content=JPEG, headers={"content-type": "image/jpeg"})
    labels = client.get(f"/api/producers/{producer}").json()["labels"]
    assert labels[str(ids["2016"])]["from_vintage"] is None
    assert labels[str(ids["2019"])]["from_vintage"] == "2016"  # no label of its own: the nearest vintage's


def test_the_cellars_lines_carry_their_wines_label(client, photo_dir):
    from db import Bottle, Wine as W
    wid = wine_id(client)
    with client.app.dependency_overrides[__import__("db").get_session]().__next__() as s:
        w = s.get(W, wid)
        other = W(producer_id=w.producer_id, cuvee="Another", vintage="2016", region_id=w.region_id)
        s.add(other)
        s.flush()
        s.add_all([Bottle(wine_id=wid, qty=2, location="H1"), Bottle(wine_id=other.id, qty=1, location="H1")])
        s.commit()
    lines = [b for b in client.get("/api/cellar").json()["bottles"] if b["wine_id"] == wid]
    assert lines and all(b["label"] is None for b in lines)
    client.put(f"/api/wines/{wid}/label", content=JPEG, headers={"content-type": "image/jpeg"})
    lines = [b for b in client.get("/api/cellar").json()["bottles"] if b["wine_id"] == wid]
    assert all(b["label"]["url"].startswith(f"/api/tastings/photos/wine-label-{wid}.jpg") for b in lines)
    others = [b for b in client.get("/api/cellar").json()["bottles"] if b["wine_id"] != wid]
    assert all(b["label"] is None for b in others)  # another cuvée's: not this one's label


def test_the_journals_tastings_carry_their_wines_label(client, photo_dir):
    rows = client.get("/api/tastings").json()["tastings"]
    assert rows
    wid = rows[0]["wine_id"]
    assert all(t["label"] is None for t in rows)
    client.put(f"/api/wines/{wid}/label", content=JPEG, headers={"content-type": "image/jpeg"})
    rows = client.get("/api/tastings").json()["tastings"]
    assert all(t["label"]["url"].startswith(f"/api/tastings/photos/wine-label-{wid}.jpg") for t in rows if t["wine_id"] == wid)


def test_an_evenings_photo_follows_it(client, photo_dir):
    """Moved to another day or place, once nothing is left at the old one and the new one has no photo."""
    def add(wine, day=DAY):
        return client.post("/api/tastings", json={"source": "other", "wine": wine, "date": day, "place": 1}).json()["id"]
    files = lambda: sorted(p.name for p in photo_dir.iterdir())  # noqa: E731
    put(client, JPEG)
    second = add(1)
    move = lambda i, day, place=1: client.put(f"/api/tastings/{i}", json={"date": day, "place": place})  # noqa: E731
    move(1, "2024-03-02")
    assert files() == [f"Odette_{DAY}.jpg"]  # the other wine is still there
    move(second, "2024-03-02")
    assert files() == ["Odette_2024-03-02.jpg"]
    assert client.get(f"/api/tastings/{second}").json()["photo"]
    move(1, "2024-03-02", {"name": "Zen"})
    move(second, "2024-03-02", {"name": "Zen"})
    assert files() == ["Zen_2024-03-02.jpg"]
    # the new day has its own: both are kept
    client.put("/api/photos", params={"place": "Zen", "date": "2024-03-05"}, content=PNG, headers={"content-type": "image/png"})
    zen = client.get(f"/api/tastings/{second}").json()["place"]["id"]
    move(1, "2024-03-05", zen)
    move(second, "2024-03-05", zen)
    assert files() == ["Zen_2024-03-02.jpg", "Zen_2024-03-05.png"]


def test_a_visits_photo_follows_it(client, photo_dir):
    visit = client.post("/api/visits", json={"date": "2024-06-01", "place": 1}).json()["id"]
    put(client, JPEG, day="2024-06-01")
    client.put(f"/api/visits/{visit}", json={"date": "2024-06-02", "place": 1})
    assert [p.name for p in photo_dir.iterdir()] == ["Odette_2024-06-02.jpg"]


def test_a_deleted_wines_labels_go_with_it(client, photo_dir):
    wine = lambda cuvee: client.post("/api/wines", json={"producer": 1, "cuvee": cuvee, "vintage": "2019", "type": "Red"}).json()["id"]  # noqa: E731
    gone, other = wine("A"), wine("B")
    for name in (f"wine-label-{gone}.jpg", f"wine-label-{gone}-spare-1.png", f"wine-label-{other}.jpg", f"wine-label-{gone}0.jpg"):
        photo_dir.mkdir(exist_ok=True)
        (photo_dir / name).write_bytes(JPEG)
    assert client.delete(f"/api/wines/{gone}").status_code == 200
    assert sorted(p.name for p in photo_dir.iterdir()) == sorted([f"wine-label-{other}.jpg", f"wine-label-{gone}0.jpg"])
