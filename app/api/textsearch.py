"""Accent- and case-insensitive matching for type-aheads and global search: "cote rotie" finds "Côte-Rôtie",
"evangile" finds "L'Évangile". Done in Python so it behaves the same on SQLite and Postgres."""
import re
import unicodedata
from functools import lru_cache


@lru_cache(maxsize=65536)
def fold(s):
    """Lowercase without accents; hyphens and apostrophes become spaces."""
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return s.replace("-", " ").replace("'", " ").replace("’", " ")


def words(s):
    """fold(), then only its letters and digits, one space apart: "Muscat À Petits-Grains" -> "muscat a petits grains"
    (names matched whatever their punctuation)"""
    return " ".join(re.findall(r"[a-z0-9]+", fold(s)))


def one_off(a, b):
    """a and b differ by one letter at most: one left out, one too many, or one changed ("fournaux", "fourneaux")"""
    if a == b:
        return True
    if abs(len(a) - len(b)) > 1:
        return False
    if len(a) > len(b):
        a, b = b, a
    i = 0
    while i < len(a) and a[i] == b[i]:
        i += 1
    return a[i + 1:] == b[i + 1:] if len(a) == len(b) else a[i:] == b[i + 1:]


def near(w, h):
    """A word of 5 letters or more one letter off a word of h (a misspelling, or a name spelt two ways)"""
    return len(w) >= 5 and any(one_off(w, x) for x in re.findall(r"[a-z0-9]+", h))


def matches(q, *fields, typos=False):
    """Rank of a match (lower is better) or None: every word must appear in one of the fields.
    Rank 0 when the first field starts with the whole query, 1 when it starts with one of its words, 2 elsewhere;
    with typos, a word one letter off a field's word (5 letters or more) matches too, ranked 3."""
    words = fold(q).split()
    hay = [fold(f) for f in fields]
    if not all(any(w in h for h in hay) for w in words):
        if typos and all(any(w in h or near(w, h) for h in hay) for w in words):
            return 3
        return None
    head = hay[0]
    return 0 if head.startswith(fold(q).strip()) else 1 if any(head.startswith(w) for w in words) else 2


class Index:
    """rows ready to search many times: their fields folded once, not on every query; for typos, each word of
    theirs listed once with the rows it is in (a query's word is compared with each word, not each row)"""

    def __init__(self, rows, fields):
        self.rows = rows
        self.hay = [tuple(fold(f) for f in fields(row)) for row in rows]
        self._vocab = None

    def _near(self, w):
        """the rows with a word one letter off w"""
        if self._vocab is None:
            self._vocab = {}
            for i, hay in enumerate(self.hay):
                for h in hay:
                    for x in re.findall(r"[a-z0-9]+", h):
                        self._vocab.setdefault(x, set()).add(i)
        return set().union(*(ids for x, ids in self._vocab.items() if abs(len(x) - len(w)) <= 1 and one_off(w, x)))

    def search(self, q, limit):
        """as search(rows, q, fields, limit)"""
        if not q or not q.strip():
            return self.rows[:limit]
        fq = fold(q)
        ws, whole = fq.split(), fq.strip()
        having = {w: {i for i, hay in enumerate(self.hay) if any(w in h for h in hay)} for w in set(ws)}
        found = set.intersection(*having.values())

        def rank(i):
            head = self.hay[i][0]
            return 0 if head.startswith(whole) else 1 if any(head.startswith(w) for w in ws) else 2

        ranked = [(rank(i), i) for i in found]
        if len(ranked) < limit and any(len(w) >= 5 for w in ws):
            loose = set.intersection(*(having[w] | (self._near(w) if len(w) >= 5 else set()) for w in set(ws)))
            ranked += [(3, i) for i in loose - found]
        return [self.rows[i] for _, i in sorted(ranked)[:limit]]


def search(rows, q, fields, limit):
    """The best `limit` rows for query q; `fields(row)` gives the texts to match, the first one ranks. Short of
    `limit`, the rows one letter off follow ("fournaux" finds "Aux Fourneaux")."""
    if not q or not q.strip():
        return rows[:limit]
    ranked = [(r, i, row) for i, row in enumerate(rows) if (r := matches(q, *fields(row))) is not None]
    if len(ranked) < limit and any(len(w) >= 5 for w in fold(q).split()):
        found = {i for _, i, _ in ranked}
        ranked += [(r, i, row) for i, row in enumerate(rows)
                   if i not in found and (r := matches(q, *fields(row), typos=True)) is not None]
    return [row for _, _, row in sorted(ranked, key=lambda x: (x[0], x[1]))][:limit]
