"""Grand cru and premier cru, for the maps' darker shades: 2 for a grand cru, 1 for a premier cru, 0 otherwise.

No source says so outright, so:
- an appellation by its name: "... Grand Cru ...", one of Burgundy's 33 grand cru appellations (Chambertin, Musigny,
  Corton...), or "... Premier Cru" / "1er Cru". Saint-Émilion Grand Cru is a whole appellation's tier, not a cru: none;
- a vineyard by where it lies: mostly (CONTAINED) inside an INAO grand cru's vines (inao_denom outlines named as
  above: Burgundy's and Alsace's grand crus), else inside a premier cru's; INAO's own premier cru climats
  ("vineyard:inao-pc:...") are premier crus at least. INAO's premier cru outlines include the grand cru land
  (it may be declassified), so grand cru is tried first. Champagne's crus are whole villages (the échelle des crus):
  the store's champagne_cru source says each one's level ("grand cru", "premier cru").
Worked out once per store (lru_cache), from the store's display outlines.
"""
import re
import unicodedata
from functools import lru_cache

CONTAINED = 0.5
# "grand cru", "premier cru", "1er cru" as INAO writes them in its names: capitalised for showing
CRU_WORDS = re.compile(r"\b([Gg]rand|[Pp]remier|1er) cru\b")


def cru_case(name):
    """A name with its rank capitalised: "Alsace grand cru Brand" -> "Alsace Grand Cru Brand", "Pommard premier cru
    Les Epenots" -> "Pommard Premier Cru Les Epenots" (the official names write it in lower case)"""
    return CRU_WORDS.sub(lambda m: f"{m.group(1).capitalize()} Cru", name) if name else name


NOT_CRUS = ("saint-emilion grand cru", "saint emilion grand cru", "st-emilion grand cru", "st emilion grand cru")

BURGUNDY_GRAND_CRUS = {
    "chambertin", "chambertin-clos de beze", "chapelle-chambertin", "charmes-chambertin", "griotte-chambertin",
    "latricieres-chambertin", "mazis-chambertin", "mazoyeres-chambertin", "ruchottes-chambertin",
    "clos de la roche", "clos saint-denis", "clos de tart", "clos des lambrays", "bonnes-mares", "musigny",
    "clos de vougeot", "clos vougeot", "clos de vougeot ou clos vougeot", "echezeaux", "grands-echezeaux",
    "la grande rue", "la romanee", "la tache", "richebourg", "romanee-conti", "romanee-saint-vivant",
    "corton", "corton-charlemagne", "charlemagne", "montrachet", "le montrachet", "chevalier-montrachet",
    "batard-montrachet", "bienvenues-batard-montrachet", "criots-batard-montrachet",
}


def _fold(name):
    text = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", text.replace("\u2019", "'")).strip()


def name_level(name):
    """2, 1 or 0 from a name alone."""
    n = _fold(name)
    if n.startswith(NOT_CRUS):
        return 0
    if "grand cru" in n or n in BURGUNDY_GRAND_CRUS:
        return 2
    if "premier cru" in n or re.search(r"\b1er cru\b", n):
        return 1
    return 0


def appellation_level(a):
    return name_level(a.name)


@lru_cache
def _vineyard_levels():
    """{vineyard store source_id: 1 or 2}"""
    import numpy as np
    import pyarrow.parquet as pq
    import shapely
    import geo

    def read(source, columns):
        path = f"{geo.SHAPES_DIR}/{source}.parquet"
        try:
            return pq.read_table(path, columns=columns).to_pydict()
        except (OSError, ValueError):
            return None

    inao, vines = read("inao_denom", ["name", "display"]), read("vineyard", ["source_id", "display"])
    if not vines:
        return {}
    levels = {}
    shapes = shapely.make_valid(shapely.from_wkb(np.array(vines["display"], dtype=object)))  # rounded: may self-touch
    areas = shapely.area(shapes)
    for level in (1, 2):  # grand cru last: it wins
        crus = [g for n, g in zip(inao["name"], inao["display"]) if g is not None and name_level(n) == level] if inao else []
        if not crus:
            continue
        area = shapely.union_all(shapely.make_valid(shapely.from_wkb(np.array(crus, dtype=object))))
        shapely.prepare(area)
        near = np.flatnonzero(shapely.intersects(shapes, area))
        inside = shapely.area(shapely.intersection(shapes[near], area))
        for i, a in zip(near, inside):
            if areas[i] and a / areas[i] >= CONTAINED:
                levels[vines["source_id"][i]] = level
    for sid in vines["source_id"]:  # INAO's premier cru climats are premier crus, whatever they straddle (and
        # Chablis's from its cahier des charges: geo_scripts/vineyards/build_chablis_premier_cru.py)
        if sid.startswith(("inao-pc:", "chablis-pc:")):
            levels[sid] = 1
    return levels


@lru_cache
def _champagne_levels():
    """{champagne_cru source_id: 1 or 2}: the store's own levels"""
    import pyarrow.parquet as pq
    import geo
    try:
        t = pq.read_table(f"{geo.SHAPES_DIR}/champagne_cru.parquet", columns=["source_id", "level"]).to_pydict()
    except (OSError, ValueError):
        return {}
    return {sid: name_level(level or "") for sid, level in zip(t["source_id"], t["level"])}


# A lieu-dit's share in a cru's outline for it to be that cru, and for it to be partly one (below: the cadastre's and
# INAO's lines don't quite agree, a sliver along the edge isn't a part)
LIEU_CRU, LIEU_PART = 0.5, 0.15


def _cru_words(text):
    return {w for w in re.findall(r"[a-z0-9]+", _fold(text)) if w not in {"le", "la", "les", "l", "au", "aux", "du", "de",
                                                                              "des", "d", "en", "sur", "sous", "premier",
                                                                              "grand", "cru", "1er", "clos"}}


def _best(name, found):
    """The cru a lieu-dit is, of [(cru name, share)] all large enough: one named after it ("En Cailleret" is Volnay
    Premier Cru Les Caillerets, not the whole Volnay Premier Cru), else a named climat, else the largest share"""
    mine = _cru_words(name)

    def score(f):
        cru, share = f
        theirs = _cru_words(cru)
        own = bool(mine & theirs) or any(w[:5] == t[:5] for w in mine for t in theirs if len(w) >= 5 and len(t) >= 5)
        named = not re.search(r"(premier|grand) cru$", _fold(cru))  # "Volnay premier cru" alone: the village's whole
        return own, named, share
    return max(found, key=score)


# The store's lieu_dit file says its crus itself once store_facts.py has run (build_shapes.py runs it): this key in
# its schema metadata, each lieu-dit's cru in its details ("cru", "cru_name", "cru_share")
FACTS_KEY = b"winelib_lieu_crus"


@lru_cache
def _lieu_levels():
    """{lieu_dit store id: (1 or 2, the cru's name, its share of the lieu-dit)}: as the store's lieu_dit file says
    (store_facts.py), else worked out here (compute_lieu_levels)"""
    import json
    import pyarrow.parquet as pq
    import geo
    path = f"{geo.SHAPES_DIR}/lieu_dit.parquet"
    try:
        stored = FACTS_KEY in (pq.read_schema(path).metadata or {})
    except (OSError, ValueError):
        return {}
    if not stored:
        return compute_lieu_levels(geo.SHAPES_DIR)
    t = pq.read_table(path, columns=["source_id", "details"]).to_pydict()
    levels = {}
    for sid, d in zip(t["source_id"], t["details"]):
        if d and '"cru"' in d:
            d = json.loads(d)
            levels[sid] = (d["cru"], d["cru_name"], d["cru_share"])
    return levels


def compute_lieu_levels(shapes_dir):
    """{lieu_dit store id: (1 or 2, the cru's name, its share of the lieu-dit)}: the cadastre's lieux-dits inside an
    INAO grand or premier cru outline (inao_denom), grand cru first (INAO's premier cru outlines hold the grand crus'
    land too); one only partly inside (LIEU_PART to LIEU_CRU of it) gets the share it has"""
    import numpy as np
    import pyarrow.parquet as pq
    import shapely
    try:
        lieux = pq.read_table(f"{shapes_dir}/lieu_dit.parquet", columns=["source_id", "name", "display"]).to_pydict()
        inao = pq.read_table(f"{shapes_dir}/inao_denom.parquet", columns=["name", "display"]).to_pydict()
    except (OSError, ValueError):
        return {}
    crus = [(n, g, name_level(n)) for n, g in zip(inao["name"], inao["display"]) if g is not None and name_level(n)]
    if not crus:
        return {}
    shapes = shapely.make_valid(shapely.from_wkb(np.array([g for _, g, _ in crus], dtype=object)))
    places = shapely.make_valid(shapely.from_wkb(np.array(lieux["display"], dtype=object)))
    areas = shapely.area(places)
    pairs = shapely.STRtree(shapes).query(places, predicate="intersects")
    inside = shapely.area(shapely.intersection(places[pairs[0]], shapes[pairs[1]]))
    found = {}
    for i, c, a in zip(pairs[0], pairs[1], inside):
        if areas[i] and a / areas[i] >= LIEU_PART:
            found.setdefault(i, []).append((crus[c][0], crus[c][2], round(float(a / areas[i]), 2)))
    levels = {}
    for i, hits in found.items():
        for level in (2, 1):
            whole = [(n, s) for n, lv, s in hits if lv == level and s >= LIEU_CRU]
            if whole:
                cru, share = _best(lieux["name"][i], whole)
                levels[lieux["source_id"][i]] = (level, cru_case(cru), share)
                break
        else:  # partly a cru: the largest part, a grand cru's first
            level = max(lv for _, lv, _ in hits)
            cru, share = _best(lieux["name"][i], [(n, s) for n, lv, s in hits if lv == level])
            levels[lieux["source_id"][i]] = (level, cru_case(cru), share)
    return levels



def lieu_cru(sid):
    """A lieu-dit's cru: {"cru": 1 or 2, "cru_name", "cru_share"} (share under 1: partly), or {} when it's none"""
    found = _lieu_levels().get(sid)
    return {"cru": found[0], "cru_name": found[1], "cru_share": found[2]} if found else {}


# "Savigny-lès-Beaune Premier Cru Aux Fourneaux": what follows the rank, the climat's own name
_AFTER_RANK = re.compile(r"\b(?:premier|grand|1er) cru\s+(\S.*)$", re.IGNORECASE)


def short_name(name):
    """A cru's name without its village and rank, where a badge and the village say them: "Aux Fourneaux" for
    "Savigny-lès-Beaune Premier Cru Aux Fourneaux"; the name itself when nothing follows the rank ("Chablis Premier
    Cru", "Chambertin")"""
    m = _AFTER_RANK.search(name or "")
    return m.group(1) if m else name


RANK_TAG = {1: "1er", 2: "GC"}


def vineyard_level(v):
    boundary = getattr(v, "boundary", None) or ""
    if boundary.startswith("lieu_dit:"):  # a lieu-dit taken as the vineyard: wholly in a cru (lieu_cru), else none
        c = lieu_cru(boundary.split(":", 1)[1])
        return c["cru"] if c and c["cru_share"] >= LIEU_CRU else 0
    if boundary.startswith("champagne_cru:"):
        return _champagne_levels().get(boundary.split(":", 1)[1], 0)
    if not boundary.startswith("vineyard:"):
        return 0
    return _vineyard_levels().get(boundary.split(":", 1)[1], 0)


def warm():
    """Works out the vineyards' crus ahead of the first map request (geo.warm)."""
    _vineyard_levels()
    _lieu_levels()


def reset():
    _vineyard_levels.cache_clear()
    _lieu_levels.cache_clear()
    _champagne_levels.cache_clear()
