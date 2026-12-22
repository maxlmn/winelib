"""Lists of wines to find and taste: their entries (wines, cuvées any vintage, producers; mixed), each ticked when
tasted (that vintage, any vintage of the cuvée, any wine of the producer) and with the bottles owned, worked out from
the tastings and the cellar, never stored. Also which lists a wine or a producer is on (its pages)."""
from collections import defaultdict
from datetime import date
from types import SimpleNamespace as Plain

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, aliased, joinedload

import list_query
from db import Appellation, Bottle, ListItem, Producer, Region, TastingNote, Wine, WineList, get_session
from list_query import Criteria
from display import iso, vintage_label

router = APIRouter()
KINDS = ("wine", "cuvee", "producer")


class ListIn(BaseModel):
    name: str = Field(min_length=1)
    description: str | None = None
    source: str | None = None
    url: str | None = None
    # made from criteria: once (the matching wines become its entries), or live (it keeps them: `live`)
    criteria: Criteria | None = None
    live: bool = False


class ItemIn(BaseModel):
    kind: str
    wine_id: int | None = None
    producer_id: int | None = None
    note: str | None = None


class ItemEdit(BaseModel):
    note: str | None = None
    position: int | None = None


def family(w):
    """A cuvée's key: the same producer, cuvée name, appellation and grape (its vintages, as on the wine page)."""
    return (w.producer_id, w.cuvee or "", w.appellation_id, w.varietal_id)


class Facts:
    """What the tastings and the cellar say about some producers' wines: per wine its tastings (count, last date,
    best rating) and the bottles owned; wines grouped by cuvée and by producer."""

    def __init__(self, session, producer_ids):
        ids = set(producer_ids)
        wines = (session.query(Wine.id, Wine.producer_id, Wine.cuvee, Wine.appellation_id, Wine.varietal_id)
                 .filter(Wine.producer_id.in_(ids)).all()) if ids else []
        self.wine = {w.id: w for w in wines}
        self.by_family, self.by_producer = defaultdict(list), defaultdict(list)
        for w in wines:
            self.by_family[family(w)].append(w.id)
            self.by_producer[w.producer_id].append(w.id)
        theirs = select(Wine.id).where(Wine.producer_id.in_(ids))
        self.tasted = {}
        self.owned = defaultdict(int)
        if self.wine:
            for wid, n, last, best in (session.query(Bottle.wine_id, func.count(TastingNote.id), func.max(TastingNote.date),
                                                     func.max(TastingNote.rating))
                                       .join(TastingNote, TastingNote.bottle_id == Bottle.id)
                                       .filter(Bottle.wine_id.in_(theirs)).group_by(Bottle.wine_id)):
                self.tasted[wid] = (n, last, best)
            for wid, qty in (session.query(Bottle.wine_id, func.sum(Bottle.qty)).filter(Bottle.wine_id.in_(theirs), Bottle.qty > 0)
                             .group_by(Bottle.wine_id)):
                self.owned[wid] = int(qty or 0)

    def wines_of(self, item):
        """The wines that count for an entry: that one, its cuvée's vintages, or its producer's wines."""
        if item.kind == "producer":
            return self.by_producer.get(item.producer_id, [])
        w = self.wine.get(item.wine_id) or item.wine
        if w is None:
            return []
        return [w.id] if item.kind == "wine" else self.by_family.get(family(w), [w.id])

    def status(self, item):
        wids = self.wines_of(item)
        tastings = [(wid, *self.tasted[wid]) for wid in wids if wid in self.tasted]
        last = max(tastings, key=lambda t: t[2] or date.min, default=None)
        return {
            "tasted": bool(tastings),
            "tastings": sum(t[1] for t in tastings),
            "last_tasted": iso(last[2]) if last else None,
            # the vintage tasted last, for a cuvée or a producer ("the 2016")
            "tasted_wine_id": last[0] if last else None,
            "best_rating": max((t[3] for t in tastings if t[3]), default=None),
            "owned": sum(self.owned.get(wid, 0) for wid in wids),
        }


def _region(item):
    w, p = item.wine, item.producer
    return (w.region_obj if w and w.region_obj else None) or (p.region_obj if p else None)


def _label(item):
    """An entry in a few words: "Producer Cuvée 2016", "Producer Cuvée (any vintage)", "Producer (any of its wines)" """
    w, p = item.wine, item.producer
    name = p.name if p else ""
    if item.kind == "producer" or w is None:
        return f"{name} (any of its wines)"
    words = " ".join(x for x in (name, w.cuvee or (w.appellation.name if w.appellation else ""),
                                 vintage_label(w.vintage, w.disgorgement_date) if item.kind == "wine" else "") if x)
    return words + (" (any vintage)" if item.kind == "cuvee" else "")


def item_json(item, facts):
    w, p = item.wine, item.producer
    region = _region(item)
    return {
        "id": item.id, "kind": item.kind, "note": item.note, "position": item.position,
        "producer": {"id": p.id, "name": p.name} if p else None,
        "wine": {"id": w.id, "cuvee": w.cuvee or "", "vintage": vintage_label(w.vintage, w.disgorgement_date),
                 "color": w.type, "appellation": w.appellation.name if w.appellation else None} if w and item.kind != "producer" else None,
        "region": region.name if region else None,
        # the wines that count for it (that one, its cuvée's vintages, its producer's): the wine list prints your
        # bottles of them
        "wine_ids": facts.wines_of(item),
        **facts.status(item),
    }


def items_of(session, lst):
    """A list's entries: those stored, or a live list's, made from its criteria now (kept for the request)."""
    if not lst.criteria:
        return lst.items
    cache = session.info.setdefault("live_items", {})
    if lst.id not in cache:
        cache[lst.id] = list_query.entries(list_query.matching(session, list_query.load(lst.criteria)))
    return cache[lst.id]


def summary(lst, facts, items=None, statuses=None):
    """`statuses`: the entries' own (facts.status), when they're already worked out."""
    items = lst.items if items is None else items
    statuses = [facts.status(i) for i in items] if statuses is None else statuses
    tasted = sum(s["tasted"] for s in statuses)
    criteria = list_query.load(lst.criteria)
    return {"id": lst.id, "name": lst.name, "description": lst.description, "source": lst.source, "url": lst.url,
            "is_wishlist": bool(lst.is_wishlist),
            "entries": len(statuses), "tasted": tasted, "owned": sum(1 for s in statuses if s["owned"]),
            "kinds": sorted({i.kind for i in items}),
            # a live list: its criteria, and in words
            "criteria": criteria.model_dump() if criteria else None,
            "live": list_query.describe(criteria) if criteria else None}


def _every_list(session):
    """[(list, its entries)] for every list, for their progress and dots. The entries are read as plain rows with what
    those need, in the shape of ListItems: a thousand of them as records was most of the page's wait."""
    own, makers = aliased(Region), aliased(Region)  # the wine's region, its producer's
    rows = (session.query(ListItem.id, ListItem.list_id, ListItem.kind, ListItem.note, ListItem.position, ListItem.wine_id,
                          ListItem.producer_id, Wine.producer_id.label("wine_producer_id"), Wine.cuvee, Wine.vintage,
                          Wine.disgorgement_date, Wine.type, Wine.appellation_id, Wine.varietal_id,
                          Appellation.name.label("appellation"), Producer.name.label("producer"),
                          own.name.label("region"), makers.name.label("producer_region"))
            .outerjoin(Wine, ListItem.wine_id == Wine.id).outerjoin(Producer, ListItem.producer_id == Producer.id)
            .outerjoin(Appellation, Wine.appellation_id == Appellation.id).outerjoin(own, Wine.region_id == own.id)
            .outerjoin(makers, Producer.region_id == makers.id).order_by(ListItem.position, ListItem.id))
    named = lambda name: Plain(name=name) if name is not None else None  # noqa: E731
    entries = defaultdict(list)
    for r in rows:
        wine = Plain(id=r.wine_id, producer_id=r.wine_producer_id, cuvee=r.cuvee, vintage=r.vintage, type=r.type,
                     disgorgement_date=r.disgorgement_date, appellation_id=r.appellation_id, varietal_id=r.varietal_id,
                     appellation=named(r.appellation), region_obj=named(r.region)) if r.wine_id else None
        producer = Plain(id=r.producer_id, name=r.producer, region_obj=named(r.producer_region)) if r.producer_id else None
        entries[r.list_id].append(Plain(id=r.id, kind=r.kind, note=r.note, position=r.position, wine_id=r.wine_id,
                                        producer_id=r.producer_id, wine=wine, producer=producer))
    found = session.query(WineList).order_by(WineList.name).all()
    return [(lst, items_of(session, lst) if lst.criteria else entries[lst.id]) for lst in found]


def _lists(session, *filters):
    items = joinedload(WineList.items)
    q = session.query(WineList).options(items.joinedload(ListItem.wine).joinedload(Wine.region_obj),
                                        items.joinedload(ListItem.wine).joinedload(Wine.appellation),
                                        items.joinedload(ListItem.producer).joinedload(Producer.region_obj))
    return q.filter(*filters).order_by(WineList.name).all()


def _get(session, list_id):
    found = _lists(session, WineList.id == list_id)
    if not found:
        raise HTTPException(404, "List not found")
    return found[0]


def _facts_for(session, lists):
    return Facts(session, {i.producer_id for lst in lists for i in items_of(session, lst)})


@router.get("/api/lists")
def lists(session: Session = Depends(get_session)):
    """Every list with its progress, and each entry's tick for the row of bottle ends."""
    found = _every_list(session)
    facts = Facts(session, {i.producer_id for _, items in found for i in items})
    out = []
    for lst, items in found:
        statuses = [facts.status(i) for i in items]
        row = summary(lst, facts, items, statuses)
        row["dots"] = []
        for i, st in zip(items, statuses):
            region = _region(i)
            row["dots"].append({"tasted": st["tasted"], "owned": bool(st["owned"]), "region": region.name if region else None,
                                "color": i.wine.type if i.wine and i.kind != "producer" else None, "note": i.note,
                                "label": _label(i)})
        out.append(row)
    return out


@router.get("/api/lists/in-cellar")
def in_cellar(session: Session = Depends(get_session)):
    """The lists naming the wines in the cellar: per wine owned, each list naming it (that vintage, its cuvée, or its
    producer), "waiting" when its entry isn't ticked yet: "What should I open?" suggests those first."""
    found = [(lst, items) for lst, items in _every_list(session) if not lst.criteria]
    facts = Facts(session, {i.producer_id for _, items in found for i in items})
    out = defaultdict(dict)
    for lst, items in found:
        for i in items:
            waiting = not facts.status(i)["tasted"]
            for wid in facts.wines_of(i):
                if not facts.owned.get(wid):
                    continue
                had = out[wid].get(lst.id)
                if had is None or (waiting and not had["waiting"]):
                    out[wid][lst.id] = {"list_id": lst.id, "list": lst.name, "note": i.note, "as": i.kind, "waiting": waiting}
    return {wid: sorted(by_list.values(), key=lambda x: (not x["waiting"], x["list"])) for wid, by_list in out.items()}


@router.post("/api/lists/wishlist")
def wishlist(session: Session = Depends(get_session)):
    """The wishlist's id (the wine page's Wishlist button adds to it): made on first use, named Wishlist."""
    lst = session.query(WineList).filter(WineList.is_wishlist.is_(True)).first()
    if lst is None:
        lst = session.query(WineList).filter(func.lower(WineList.name) == "wishlist").first()             or WineList(name="Wishlist", description="Wines you’d like", created=date.today())
        lst.is_wishlist = True
        session.add(lst)
        session.commit()
    return {"id": lst.id}


@router.get("/api/lists/{list_id}")
def list_detail(list_id: int, session: Session = Depends(get_session)):
    lst = _get(session, list_id)
    facts = _facts_for(session, [lst])
    items = items_of(session, lst)
    return {**summary(lst, facts, items), "items": [item_json(i, facts) for i in items]}


@router.post("/api/lists/preview")
def preview(criteria: Criteria, session: Session = Depends(get_session)):
    """The wines some criteria take: how many, and the first ones by name (the New list form, the MCP server)."""
    wines = list_query.matching(session, criteria)
    return {"count": len(wines), "describe": list_query.describe(criteria),
            "wines": [{"id": w.id, "label": " ".join(x for x in (w.producer.name if w.producer else "", w.cuvee, w.vintage) if x),
                       "color": w.type, "region": w.region_obj.name if w.region_obj else None} for w in wines[:60]]}


def _fill(lst, data: ListIn):
    lst.name = data.name.strip()
    lst.description = (data.description or "").strip() or None
    lst.source = (data.source or "").strip() or None
    lst.url = (data.url or "").strip() or None


@router.post("/api/lists")
def create(data: ListIn, session: Session = Depends(get_session)):
    if session.query(WineList).filter(func.lower(WineList.name) == data.name.strip().lower()).first():
        raise HTTPException(409, f"There's already a list named “{data.name.strip()}”")
    lst = WineList(created=date.today())
    _fill(lst, data)
    session.add(lst)
    added = 0
    if data.criteria is not None and not data.criteria.empty():
        if data.live:  # it keeps its criteria
            lst.criteria = list_query.dump(data.criteria)
        else:  # made once: the matching wines become its entries
            for i, w in enumerate(list_query.matching(session, data.criteria)):
                session.add(ListItem(list=lst, kind="wine", wine_id=w.id, producer_id=w.producer_id, position=i + 1))
                added += 1
    session.commit()
    return {"id": lst.id, "added": added}


@router.put("/api/lists/{list_id}")
def edit(list_id: int, data: ListIn, session: Session = Depends(get_session)):
    lst = _get(session, list_id)
    other = session.query(WineList).filter(func.lower(WineList.name) == data.name.strip().lower(), WineList.id != lst.id).first()
    if other:
        raise HTTPException(409, f"There's already a list named “{data.name.strip()}”")
    _fill(lst, data)
    if "criteria" in data.model_fields_set and lst.criteria:  # a live list's criteria changed
        if data.criteria is None or data.criteria.empty():
            raise HTTPException(422, "A live list needs at least one criterion")
        lst.criteria = list_query.dump(data.criteria)
    session.commit()
    return {"id": lst.id}


@router.delete("/api/lists/{list_id}")
def remove(list_id: int, session: Session = Depends(get_session)):
    session.delete(_get(session, list_id))
    session.commit()
    return {"deleted": list_id}


@router.post("/api/lists/{list_id}/items")
def add_item(list_id: int, data: ItemIn, session: Session = Depends(get_session)):
    """Adds a wine (that vintage), a cuvée (any vintage of the wine's) or a producer; one already there is kept."""
    lst = _get(session, list_id)
    if lst.criteria:
        raise HTTPException(409, "A live list shows what its criteria match: change them, not its entries")
    if data.kind not in KINDS:
        raise HTTPException(422, f"An entry is one of {', '.join(KINDS)}")
    if data.kind == "producer":
        p = session.get(Producer, data.producer_id) if data.producer_id else None
        if p is None:
            raise HTTPException(404, "Producer not found")
        wine_id, producer_id = None, p.id
        same = [i for i in lst.items if i.kind == "producer" and i.producer_id == p.id]
    else:
        w = session.get(Wine, data.wine_id) if data.wine_id else None
        if w is None:
            raise HTTPException(404, "Wine not found")
        wine_id, producer_id = w.id, w.producer_id
        same = [i for i in lst.items if i.kind == data.kind and i.wine_id is not None
                and (i.wine_id == w.id if data.kind == "wine" else family(i.wine) == family(w))]
    if same:
        return {"id": same[0].id, "existing": True}
    item = ListItem(list=lst, kind=data.kind, wine_id=wine_id, producer_id=producer_id,
                    note=(data.note or "").strip() or None, position=max((i.position for i in lst.items), default=0) + 1)
    session.add(item)
    session.commit()
    return {"id": item.id, "existing": False}


def _item(session, list_id, item_id):
    item = session.get(ListItem, item_id)
    if item is None or item.list_id != list_id:
        raise HTTPException(404, "Not on this list")
    return item


@router.put("/api/lists/{list_id}/items/{item_id}")
def edit_item(list_id: int, item_id: int, data: ItemEdit, session: Session = Depends(get_session)):
    item = _item(session, list_id, item_id)
    if data.note is not None:
        item.note = data.note.strip() or None
    if data.position is not None:
        item.position = data.position
    session.commit()
    return {"id": item.id}


@router.delete("/api/lists/{list_id}/items/{item_id}")
def remove_item(list_id: int, item_id: int, session: Session = Depends(get_session)):
    session.delete(_item(session, list_id, item_id))
    session.commit()
    return {"deleted": item_id}


def memberships(session, wine=None, producer=None):
    """The lists a wine is on (as that vintage, another vintage of it, or its cuvée; not through its producer: the
    producer's page says those) or a producer is on (itself or one of its wines): [{list's summary, "as": entry kind,
    "item": its status, "this": the entry is that wine itself (a wine's)}]."""
    pid = wine.producer_id if wine is not None else producer.id
    items = (session.query(ListItem).options(joinedload(ListItem.wine)).filter(ListItem.producer_id == pid).all())
    if wine is not None:
        items = [i for i in items if i.kind != "producer" and i.wine is not None and family(i.wine) == family(wine)]
    if not items:
        return []
    found = {lst.id: lst for lst in _lists(session, WineList.id.in_({i.list_id for i in items}))}
    facts = _facts_for(session, found.values())
    out = []
    for i in sorted(items, key=lambda i: found[i.list_id].name):
        out.append({**summary(found[i.list_id], facts), "as": i.kind, "item": {"id": i.id, "note": i.note, **facts.status(i)},
                    "wine": {"cuvee": i.wine.cuvee or "", "vintage": i.wine.vintage} if i.wine and i.kind != "producer" else None,
                    "this": wine is not None and i.wine_id == wine.id and i.kind == "wine"})
    return out


@router.get("/api/lists-of")
def lists_of(wine_id: int | None = None, producer_id: int | None = None, session: Session = Depends(get_session)):
    """The lists a wine or a producer is on (their pages)."""
    if wine_id:
        w = session.get(Wine, wine_id)
        if w is None:
            raise HTTPException(404, "Wine not found")
        return memberships(session, wine=w)
    p = session.get(Producer, producer_id) if producer_id else None
    if p is None:
        raise HTTPException(404, "Producer not found")
    return memberships(session, producer=p)


def marks(session, wines):
    """The lists naming these wines, for the marks beside each vintage: ({wine id: [list names]} for an entry of
    that vintage, {cuvée key: [list names]} for an entry of the cuvée, any vintage). Producer entries aren't marks
    (the Lists card shows them)."""
    pids = {w.producer_id for w in wines}
    if not pids:
        return {}, {}
    items = (session.query(ListItem).options(joinedload(ListItem.wine), joinedload(ListItem.list))
             .filter(ListItem.producer_id.in_(pids), ListItem.kind.in_(("wine", "cuvee"))).all())
    by_wine, by_family = defaultdict(list), defaultdict(list)
    for i in items:
        if i.wine is None:
            continue
        target = by_wine[i.wine_id] if i.kind == "wine" else by_family[family(i.wine)]
        if i.list.name not in target:
            target.append(i.list.name)
    return dict(by_wine), dict(by_family)
