"""A cellar from a CSV: the export of another app (CellarTracker, Vivino) or your own spreadsheet. One row per wine,
with its bottles when it has a quantity or a location, and a tasting when it has a tasting date, rating or note. Run
from Settings › Maintenance (Import a cellar): a preview by producer to tick, then the ticked rows are added.

Columns are recognised by their header (CellarTracker's and Vivino's among others), else picked on the card:
producer, cuvée, vintage, colour (and a category: sparkling, sweet, fortified), grape, appellation, region, country,
quantity, location (and a bin), size, price, currency, purchase date, vendor, tasting date, rating, note.

What isn't there is created: producers (by name or alias, else new) and grapes. The grape column is a blend style
("Red Bordeaux Blend", CellarTracker's: the wine's blend) or the wine's grapes, the main first ("Grenache, Syrah 30%",
by name or alias; shares when given), set on a new wine only. Appellations are the reference
list's (by name or alias, the region's column tried too); one that isn't there is left empty and named in the summary.
A wine is the producer's wine of that vintage with the same cuvée (and colour, appellation when given), else a new
one; a wine whose cuvée is only close to yours ("Napa Valley Reserve" / "Napa Valley") is offered unticked, to check.
Identical bottle rows add up (each row its bottles); bottles already there (that wine's lines of the same location,
size, purchase date and price, counting the ones drunk or gone since) are left out, as a tasting already there (same
date, rating and note), so importing the same file twice adds nothing. Ratings out of 5 (Vivino's stars) or 20 become
out of 100; a range ("93-95") its middle. Dates like 3/4/2024 are read day first unless a date in the file says
otherwise or it's CellarTracker's (American, month first): the preview says which, and can be told. A price in a
currency without an exchange rate in Settings leaves its row out, named in the summary, until the rate is added.
"""
import re
from collections import defaultdict

from tasks.blends import blend_style, names_a_style
from tasks.import_scores import COLOURS, date_of, read, vintage_of  # noqa: F401  (read: for the task)
from tasks.matching import Producers, cuvee_key, is_rose, norm, same_wine
from models import Appellation, Bottle, Producer, Region, TastingNote, Varietal, Wine

FIELDS = ["producer", "cuvee", "vintage", "colour", "category", "grape", "appellation", "region", "country",
          "quantity", "location", "bin", "size", "price", "currency", "purchase_date", "vendor",
          "tasting_date", "rating", "note"]
REQUIRED = ["producer"]
# Headers that name a field (as norm() writes them), the preferred first: CellarTracker's Designation before its
# Wine (the whole name), Varietal before MasterVarietal
HEADERS = {
    "producer": ["producer", "winery", "producteur", "domaine", "estate", "maker", "chateau", "sortproducer"],
    "cuvee": ["cuvee", "designation", "wine name", "cuvee name", "label", "name", "vineyard", "wine"],
    "vintage": ["vintage", "year", "millesime", "annee", "annata"],
    "colour": ["colour", "color", "couleur", "wine type", "type", "style"],
    "category": ["category", "categorie", "wine category"],
    "grape": ["varietal", "grape", "grapes", "variety", "cepage", "cepages", "grape variety", "mastervarietal"],
    "appellation": ["appellation", "aoc", "aop", "doc", "docg", "ava", "denomination", "subregion"],
    "region": ["region", "wine region", "locale"],
    "country": ["country", "pays"],
    "quantity": ["quantity", "qty", "bottles", "count", "number of bottles", "nb bouteilles", "bouteilles"],
    "location": ["location", "storage", "cellar", "rack", "emplacement"],
    "bin": ["bin", "slot", "shelf", "position"],
    "size": ["size", "bottle size", "format", "volume"],
    "price": ["price", "cost", "purchase price", "prix", "price per bottle", "bottle price", "wine price"],
    "currency": ["currency", "devise"],
    "purchase_date": ["purchase date", "purchasedate", "purchased", "date purchased", "acquired", "date d achat"],
    "vendor": ["store", "vendor", "merchant", "shop", "purchased from", "seller", "caviste"],
    "tasting_date": ["tasting date", "tastingdate", "date tasted", "tasted", "consumed", "drunk", "scan date",
                     "date de degustation"],
    "rating": ["rating", "my rating", "your rating", "my score", "score", "points", "note sur 100"],
    "note": ["tasting notes", "tastingnotes", "my notes", "your review", "review", "notes", "note", "comment",
             "comments", "personal note", "commentaire"],
}
SIZES = {"375ml": "37.5cl", "37 5cl": "37.5cl", "half": "37.5cl", "750ml": "75cl", "75cl": "75cl", "0 75l": "75cl",
         "1500ml": "150cl", "1 5l": "150cl", "150cl": "150cl", "magnum": "150cl", "3000ml": "300cl", "3l": "300cl",
         "300cl": "300cl", "double magnum": "300cl", "jeroboam": "300cl", "6000ml": "600cl", "6l": "600cl",
         "600cl": "600cl", "imperial": "600cl", "methuselah": "600cl"}
# Region names other apps use for the app's regions
REGION_NAMES = {"burgundy": "Bourgogne", "rhone valley": "Rhone", "loire valley": "Loire", "piedmont": "Piemonte",
                "tuscany": "Toscana", "south west france": "Sud-Ouest", "southwest": "Sud-Ouest", "south west": "Sud-Ouest",
                "languedoc roussillon": "Languedoc", "corse": "Corsica", "usa": "United States"}
# A currency written as its symbol. Not "$" alone: it could be any dollar
CURRENCIES = {"€": "EUR", "EURO": "EUR", "EUROS": "EUR", "£": "GBP", "US$": "USD", "S$": "SGD", "HK$": "HKD",
              "A$": "AUD", "C$": "CAD", "NZ$": "NZD"}
NEW_WINE, YOURS = "new wine", "your wine"
EMPTY_WORDS_IN = ["cuvee", "colour", "category", "grape", "appellation", "region", "country", "location", "bin",
                  "vendor"]
SHARE = re.compile(r"\s*\(?(\d{1,3})(?:[.,]\d+)?\s*%\)?\s*")


def grapes_of(text):
    """(blend style or None, [(name, share or None)]) from a grape column: a style ("Red Bordeaux Blend") or grapes
    separated by commas, semicolons, slashes, "&", "+" or " and " ("Grenache 60%, Syrah 40%")."""
    if not (text or "").strip():
        return None, []
    if names_a_style(text):
        return blend_style(text), []
    out = []
    for part in re.split(r"[,;/&+]|\s-\s|\band\b|\bet\b", text):
        m = SHARE.search(part)
        share = int(m.group(1)) if m and 0 < int(m.group(1)) <= 100 else None
        name = " ".join(SHARE.sub(" ", part).split())
        if name:
            out.append((name, share))
    return None, out


def columns(headers):
    """{field: header}: for each field, the first of its HEADERS names among the headers."""
    keyed = {norm(h): h for h in reversed(headers)}  # the first header of a name wins
    out = {}
    for field, names in HEADERS.items():
        header = next((keyed[n] for n in names if n in keyed and keyed[n] not in out.values()), None)
        if header:
            out[field] = header
    return out


def colour_of(colour, category):
    """The app's type from a colour ("Red", "Rouge", "Red wine") and a category ("Sparkling", "Dessert"), or None."""
    def look(text):
        t = " ".join(w for w in norm(text).split() if w not in ("wine", "wines", "vin", "vino", "dry", "sec"))
        return COLOURS.get(t) if t else None
    base, kind = look(colour), look(category)
    if kind in ("Bubbles", "Bubbles Rose"):
        return "Bubbles Rose" if base == "Rose" or kind == "Bubbles Rose" else "Bubbles"
    if kind in ("Sweet", "Fortified"):
        return kind
    return base or kind


def currency_of(text):
    """A currency's code: "eur", "€" -> "EUR"; None when empty."""
    t = (text or "").strip().upper()
    return CURRENCIES.get(t, t) or None


def size_of(text):
    t = norm(text)
    return SIZES.get(t) or SIZES.get(t.replace(" ", "")) or ("75cl" if not t else text.strip())


def month_first(values):
    """Whether the file's dates are month/day/year (CellarTracker's, American): yes when one can only be read so
    (3/25/2024), no when one can only be read day first (25/3/2024), None when every one could be read both ways (or
    there's none of that form)."""
    for v in values:
        m = re.match(r"\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})", v or "")
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            if a > 12:
                return False
            if b > 12:
                return True
    return None


DATE_ORDERS = {"dmy": "day/month", "mdy": "month/day"}


def date_order(rows, mapping, given=None):
    """(order, example, sure) for the file's dates like 3/4/2024: "dmy" or "mdy" as `given` (picked on the card), else
    as a date of the file says (25/3: day first), else month first for CellarTracker's export (its iWine column,
    American) and day first for the others; `example` one of its dates of that form (None when there's none: the
    order doesn't matter), `sure` whether a date said it."""
    values = [r.get(mapping.get(f, ""), "") for r in rows for f in ("purchase_date", "tasting_date") if mapping.get(f)]
    forms = [(v.strip(), m) for v in values if (m := re.match(r"\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}", v or ""))]
    # (one that reads both ways, to show how it's read)
    example = next((v for v, m in forms if max(int(m.group(1)), int(m.group(2))) <= 12), forms[0][0] if forms else None)
    found = month_first(values)
    if given in DATE_ORDERS:
        return given, example, found is not None
    if found is not None:
        return ("mdy" if found else "dmy"), example, True
    cellartracker = bool(rows) and "iwine" in {norm(h) for h in rows[0]}
    return ("mdy" if cellartracker else "dmy"), example, False


def day(text, us=False):
    """A date from "2024-03-01", "2024-03-01 20:15:00", "1/3/2024" (day first, or month first when `us`), "Mar
    2024"...; None when it's none."""
    from datetime import date, datetime
    t = (text or "").strip()
    if not t:
        return None
    try:
        return datetime.fromisoformat(t[:19]).date() if len(t) > 10 else date.fromisoformat(t[:10])
    except ValueError:
        pass
    m = re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})", t.split()[0])
    if m:
        a, b, y = (int(x) for x in m.groups())
        y += 2000 if y < 100 else 0
        mo, d = (a, b) if us else (b, a)
        try:
            return date(y, mo, d)
        except ValueError:
            return None
    return date_of(t)


NUMBER = re.compile(r"\d[\d.,]*")


def decimal_comma(values):
    """Whether a column's numbers are written 1.250,00 (a decimal comma, "." between thousands): True when one is
    ("1.250,00", "12,50"), False when one is written 1,250.00 ("1,250.00", "12.50"), None when none tells."""
    comma = dot = False
    for v in values:
        m = NUMBER.search(v or "")
        t = m.group(0) if m else ""
        if re.search(r"\.\d{3},\d+$|,\d{1,2}$", t):
            comma = True
        if re.search(r",\d{3}\.\d+$|\.\d{1,2}$", t):
            dot = True
    return comma if comma != dot else None


def number(text, comma=None):
    """"1,250.00", "1.250,00", "€45", "45,5" -> a float, else None. `comma`: the column writes a decimal comma
    (decimal_comma), so "1.500" is 1500 (else 1.5) and "1,500" 1.5 (else 1500)."""
    m = NUMBER.search(text or "")
    if not m:
        return None
    t = m.group(0).rstrip(".,")
    if "," in t and "." in t:  # the last one is the decimal point
        t = t.replace(".", "").replace(",", ".") if t.rfind(",") > t.rfind(".") else t.replace(",", "")
    elif "," in t:
        last = t.rsplit(",", 1)[1]
        if t.count(",") > 1 or (len(last) == 3 and not comma):  # 1,250 / 1,250,000: thousands
            t = t.replace(",", "")
        else:  # 45,5: a decimal comma
            t = t.replace(",", ".")
    elif t.count(".") > 1 or (comma and "." in t and len(t.rsplit(".", 1)[1]) == 3):  # 1.250.000, or 1.500 by a decimal comma
        t = t.replace(".", "")
    try:
        return float(t)
    except ValueError:
        return None


def rating_of(text, comma=None):
    """A rating: a number ("93", "4,5"), the middle of a range ("93-95", "93/95": 94); "16/20", "4.5/5" their first
    number (out of 20, of 5). None when it's none, or above 100."""
    nums = [x for x in (number(t, comma) for t in NUMBER.findall(text or "")) if x is not None]
    if not nums:
        return None
    x = nums[0]
    if len(nums) >= 2 and re.search(r"\d\s*[-/–]\s*\d", text):
        a, b = nums[:2]
        out_of = "/" in text and b in (5, 10, 20, 100)
        if a <= b and not out_of:
            x = (a + b) / 2  # a range: its middle
    return x if x <= 100 else None


class Lookup:
    """The database's producers, appellations, regions and grapes by name."""

    def __init__(self, session):
        self.producers = Producers(session.query(Producer).all())
        self.appellations = defaultdict(list)
        for a in session.query(Appellation).all():
            for key in {norm(n) for n in [a.name, *re.split(r"[,;]", a.aliases or "")]} - {""}:
                self.appellations[key].append(a)
        self.regions = {norm(r.name): r for r in session.query(Region).all() if r.name}
        self.grapes = {norm(v.name): v for v in session.query(Varietal).all() if v.name}
        for v in list(self.grapes.values()):
            for alias in re.split(r"[,;]", v.aliases or ""):
                self.grapes.setdefault(norm(alias), v)

    def region(self, *names):
        for name in names:
            key = norm(name)
            if not key:
                continue
            r = self.regions.get(key) or self.regions.get(norm(REGION_NAMES.get(key, "")))
            if r is None:  # "Loire Valley" -> Loire
                r = next((r for k, r in self.regions.items() if k and f" {k} " in f" {key} "), None)
            if r is not None:
                return r
        return None

    def appellation(self, name, region):
        found = self.appellations.get(norm(name), []) if norm(name) not in ("", "unknown", "n a") else []
        if len(found) > 1 and region is not None:
            found = [a for a in found if a.region_id == region.id] or found[:1]
        return found[0] if found else None


def held(b):
    """The bottles a line has had: those left, those drunk (its tastings) and those gone (gifted, sold...)."""
    return (b.qty or 0) + len(b.tastings) + sum(e.qty or 0 for e in b.events)


def known(text):
    """Whether a cell says something: CellarTracker writes "Unknown" where it has nothing."""
    return norm(text) not in ("unknown", "n a")


class Planner:
    """Works out what each row of a spreadsheet adds (plan). It keeps what the rows above it add and match, so that a
    wine on two rows is created once and a bottle of yours is matched once."""

    def __init__(self, session, rows, mapping, order=None, rates=None):
        self.session, self.rows, self.mapping, self.rates = session, rows, mapping, rates
        self.look = Lookup(session)
        self.commas = {f: decimal_comma(self.column(f)) for f in ("quantity", "price", "rating")}
        ratings = [rating_of(v, self.commas["rating"]) for v in self.column("rating")]
        top = max([x for x in ratings if x is not None] or [0])
        self.scale = 20 if 0 < top <= 5 else 5 if 5 < top <= 20 else 1  # stars, /20, /100
        self.us = date_order(rows, mapping, order)[0] == "mdy"
        self.wines = {}  # producer id -> its wines
        self.new_producers, self.new_wines = {}, {}  # name key -> line; wine key -> line
        self.left = {}  # bottle group (wine, location, size, purchase date, price) -> your bottles not yet matched to a row
        self.seen_tastings = set()

    def column(self, field):
        return [r.get(self.mapping[field], "") for r in self.rows] if self.mapping.get(field) else []

    def mapped_to(self, field, header):
        """Whether a field is read from the column of that name (CellarTracker's "Designation", "Wine")."""
        return bool(self.mapping.get(field)) and norm(self.mapping[field]) == header

    def row(self, n, raw):
        """A row's plan: its outcome, what it adds, what to check."""
        row = self.read(raw)
        item = {"line": n, "row": row, "actions": [], "doubts": []}
        item["outcome"] = self.identify(item, row)
        if item["outcome"]:  # why it's left out
            return item
        self.describe(item, row)
        self.find_wine(item)
        self.add_bottles(item, row)
        self.add_tasting(item, row)
        # Nothing of its own to add: your wine, or the new wine a row above adds
        yours = item["wine"] is not None or self.new_wines[item["wine_key"]] != n
        item["outcome"] = "already there" if yours and not item.get("bottle") and not item.get("tasting") else "add"
        return item

    def read(self, raw):
        """The row's cells by field."""
        row = {f: (raw.get(self.mapping[f]) or "").strip() if self.mapping.get(f) else "" for f in FIELDS}
        for f in EMPTY_WORDS_IN:
            if not known(row[f]):
                row[f] = ""
        if not row["cuvee"] and self.mapped_to("cuvee", "designation"):
            # CellarTracker: no designation, but a vineyard ("Monte Bello"): the wine's name
            row["cuvee"] = next(((raw.get(h) or "").strip() for h in raw if norm(h) == "vineyard" and known(raw.get(h) or "")), "")
        return row

    def identify(self, item, row):
        """The producer and the vintage; returns why the row is left out when they can't be told, or None."""
        if not row["producer"]:
            return "no producer"
        vintage = vintage_of(row["vintage"]) if row["vintage"] else "NV"
        if vintage is None:
            return f"vintage not understood: {row['vintage']}"
        currency = currency_of(row["currency"])
        if self.rates is not None and currency and currency not in self.rates and self.priced_bottles(row):
            item["no_rate"] = currency  # its price would count as the main currency's
            return f"currency without a rate: {currency}"
        producer, several = self.look.producers.named(row["producer"])
        if several:
            item["fits"] = several
            return "producer ambiguous"
        if producer is not None and self.look.producers.how.endswith("distinctive words"):
            item["doubts"].append(f"producer taken for {producer.name} (by its distinctive words)")
        item.update(producer=producer, producer_name=producer.name if producer else " ".join(row["producer"].split()),
                    vintage=vintage)
        return None

    def priced_bottles(self, row):
        qty = number(row["quantity"], self.commas["quantity"])
        return bool(number(row["price"], self.commas["price"])) and (qty > 0 if qty is not None else bool(row["location"] or row["bin"]))

    def describe(self, item, row):
        """The wine's appellation, region, grapes, colour and cuvée; the producer and grapes to create."""
        region = self.look.region(row["region"], row["country"])
        appellation = self.look.appellation(row["appellation"], region) or (
            self.look.appellation(row["region"], region) if not row["appellation"] else None)
        if row["appellation"] and appellation is None and known(row["appellation"]):
            item["unknown_appellation"] = row["appellation"]
        region = (appellation.region_obj if appellation is not None and appellation.region_id else None) or region
        blend, named = grapes_of(row["grape"])
        grapes = [(self.look.grapes.get(norm(name)), name, share) for name, share in named]  # (Varietal or None, ...)
        colour = colour_of(row["colour"], row["category"])
        if colour == "Bubbles" and is_rose(row["cuvee"]):  # "Brut Rosé": a sparkling rosé
            colour = "Bubbles Rose"
        item.update(appellation=appellation, region=region, grapes=grapes, blend=blend, colour=colour,
                    cuvee=self.cuvee_of(row, appellation.name if appellation else row["appellation"]))
        if item["producer"] is None:
            key = norm(row["producer"])
            item["actions"].append("new producer" if key not in self.new_producers else "new producer (above)")
            self.new_producers.setdefault(key, item["line"])
        for v, name, _ in grapes:
            if v is None:
                item["actions"].append(f"new grape {name}")

    def cuvee_of(self, row, appellation_name):
        """The cuvée's name, without the producer's and the appellation's."""
        cuvee = row["cuvee"]
        if self.mapped_to("cuvee", "wine"):  # CellarTracker's whole name: the rest
            words = cuvee.split()
            for part in (row["producer"], appellation_name):
                # its first words, compared as a whole ("Côte-Rôtie" is two words once normalised)
                cut = next((k for k in range(len(words), 0, -1) if norm(part) and norm(" ".join(words[:k])) == norm(part)), 0)
                words = words[cut:]
            cuvee = " ".join(words)
        if appellation_name and norm(cuvee) == norm(appellation_name):  # "Jamet, Côte-Rôtie": the plain wine
            return ""
        return cuvee

    def find_wine(self, item):
        """The producer's wine of that vintage with the same cuvée, colour and appellation when given, or a new one."""
        key, appellation = cuvee_key(item["cuvee"], None), item["appellation"]
        wine = item["wine"] = self.your_wine(item, key) if item["producer"] is not None else None
        wkey = item["wine_key"] = (norm(item["producer_name"]), item["vintage"], key, item["colour"],
                                   appellation and appellation.id)
        if wine is None:
            item["actions"].append(NEW_WINE if wkey not in self.new_wines else "new wine (above)")
            self.new_wines.setdefault(wkey, item["line"])

    def your_wine(self, item, key):
        producer, appellation, colour, vintage = item["producer"], item["appellation"], item["colour"], item["vintage"]
        if producer.id not in self.wines:
            self.wines[producer.id] = self.session.query(Wine).filter(Wine.producer_id == producer.id).all()
        fits = [w for w in self.wines[producer.id]
                if (w.vintage or "NV") == vintage and same_wine(cuvee_key(w.cuvee, None), key)
                and (colour is None or w.type == colour)
                and (appellation is None or w.appellation_id == appellation.id)]
        # The same cuvée (its words, generic ones aside) is sure; only a close one ("Reserve" more) is to check
        fits = [w for w in fits if cuvee_key(w.cuvee, None) == key] or fits
        if len(fits) > 1:
            fits = [w for w in fits if norm(w.cuvee or "") == norm(item["cuvee"])] or fits
        if len(fits) > 1:
            item["doubts"].append(f"{len(fits)} of your wines fit: the first is used")
        wine = fits[0] if fits else None
        if wine is not None and cuvee_key(wine.cuvee, None) != key:
            item["doubts"].append(f"close to your {wine.cuvee or '(plain)'} {wine.vintage or 'NV'}, not the same "
                                  "name: check it's that wine")
        return wine

    def add_bottles(self, item, row):
        qty = number(row["quantity"], self.commas["quantity"])
        location = " ".join(x for x in (row["location"], row["bin"]) if x)
        if not (qty or location) or (qty is not None and qty <= 0):
            return
        qty = int(qty) if qty else 1
        price, purchased = number(row["price"], self.commas["price"]), day(row["purchase_date"], self.us)
        size = size_of(row["size"])
        # Identical rows add up: each takes its bottles from your lines of that group, then adds the rest
        group = (item["wine_key"], location or None, size, purchased, price)
        if group not in self.left:
            self.left[group] = bottles_like(item["wine"], *group[1:])
        have = min(self.left[group], qty)
        self.left[group] -= have
        if have == qty:
            item["actions"].append("bottles already there")
            return
        qty -= have
        item["bottle"] = {"qty": qty, "location": location or None, "bottle_size": size,
                          "price": price, "currency": self.currency(row, price),
                          "purchase_date": purchased, "vendor": row["vendor"] or None}
        item["actions"].append(f"{qty} bottle{'s' if qty > 1 else ''}" + (f" at {location}" if location else "")
                               + (f" ({have} already there)" if have else ""))

    def currency(self, row, price):
        """The bottle's currency; without a price, one without a rate isn't kept (None: the main one)."""
        code = currency_of(row["currency"])
        return code if price or self.rates is None or code in self.rates else None

    def add_tasting(self, item, row):
        rating = rating_of(row["rating"], self.commas["rating"])
        tasted = day(row["tasting_date"], self.us)
        if not (tasted or rating or row["note"]):
            return
        rating = round(rating * self.scale) if rating else None
        note = " ".join(row["note"].split())
        key = (item["wine_key"], tasted, rating, note)
        if has_tasting(item["wine"], tasted, rating, note) or key in self.seen_tastings:
            item["actions"].append("tasting already there")
            return
        self.seen_tastings.add(key)
        item["tasting"] = {"date": tasted, "rating": rating, "notes": row["note"] or None}
        item["actions"].append("tasting" + (f" {tasted:%d %b %Y}" if tasted else "") + (f" ({rating})" if rating else ""))


def bottles_like(wine, location, size, purchased, price):
    """How many bottles you've had of a wine at that place, size, purchase date and price."""
    if wine is None:
        return 0
    return sum(held(b) for b in wine.inventory
               if b.location == location and (b.bottle_size or "75cl") == size and b.purchase_date == purchased
               and (b.price == price if b.price is None or price is None else abs(b.price - price) < 0.005))


def has_tasting(wine, tasted, rating, note):
    return wine is not None and any(t.date == tasted and t.rating == rating and " ".join((t.notes or "").split()) == note
                                    for b in wine.inventory for t in b.tastings)


def plan(session, rows, mapping, order=None, rates=None):
    """[{"line", "row", "outcome", "actions", ...}] per row: outcome "add" (a wine to create or find, bottles and a
    tasting to add) or why it's left out. `order`: how to read dates like 3/4/2024 ("dmy", "mdy"; date_order). `rates`: the
    currencies with an exchange rate; bottles priced in another are left out."""
    planner = Planner(session, rows, mapping, order, rates)
    # the line: the spreadsheet's row (blank ones counted)
    return [planner.row(getattr(raw, "line", n), raw) for n, raw in enumerate(rows, start=2)]


def apply(session, items, main_currency="EUR", consumed="Consumed", ad_hoc="Ad-Hoc"):
    """Adds the planned rows: producers, grapes and wines as needed (once each), bottles, tastings (a tasting
    without bottles of its own gets a consumed one, as a tasting logged in the app). Counts."""
    counts = dict.fromkeys(["producers", "wines", "bottles", "tastings", "grapes"], 0)
    producers, grapes, wines = {}, {}, {}
    for it in items:
        producer = it["producer"]
        if producer is None:
            key = norm(it["producer_name"])
            if key not in producers:
                producers[key] = Producer(name=it["producer_name"], region_id=it["region"].id if it["region"] else None)
                session.add(producers[key])
                counts["producers"] += 1
            producer = producers[key]
        wine_grapes = []
        for v, name, share in it["grapes"]:
            if v is None:
                gkey = norm(name)
                if gkey not in grapes:
                    grapes[gkey] = Varietal(name=name)
                    session.add(grapes[gkey])
                    counts["grapes"] += 1
                v = grapes[gkey]
            wine_grapes.append((v, share))
        wine = it["wine"]
        if wine is None:
            if it["wine_key"] not in wines:
                wines[it["wine_key"]] = Wine(producer=producer, cuvee=it["cuvee"], vintage=it["vintage"],
                                             type=it["colour"], appellation=it["appellation"], blend=it["blend"],
                                             region_id=it["region"].id if it["region"] else None)
                wines[it["wine_key"]].set_grapes(wine_grapes)
                session.add(wines[it["wine_key"]])
                counts["wines"] += 1
            wine = wines[it["wine_key"]]
        bottle = None
        if it.get("bottle"):
            b = dict(it["bottle"])
            b["currency"] = b["currency"] or main_currency
            bottle = Bottle(wine=wine, **b)
            session.add(bottle)
            counts["bottles"] += b.get("qty") or 1  # the bottles, not their lines
        if it.get("tasting"):
            if bottle is None:
                bottle = Bottle(wine=wine, qty=0, location=consumed, provenance=ad_hoc, currency=main_currency)
                session.add(bottle)
            session.add(TastingNote(bottle=bottle, **it["tasting"]))
            counts["tastings"] += 1
    return counts


def label(it):
    return f"{it.get('cuvee') or it['row'].get('cuvee') or '(plain)'} {it.get('vintage') or it['row'].get('vintage') or ''}".strip()
