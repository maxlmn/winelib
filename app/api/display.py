"""How dates, vintages and vineyards are written in the API's answers, the same on every page."""
from datetime import date


def iso(d):
    """A date as "2024-03-09" (a text as it is, None as None)."""
    if d is None:
        return None
    return d.isoformat() if isinstance(d, date) else str(d)


def vintage_label(vintage, disgorged=None):
    """"2016"; "NV", or "NV - 2019" with its disgorgement date."""
    vintage = vintage or "NV"
    return f"NV - {disgorged}" if vintage == "NV" and disgorged else vintage


# What a vineyard's outline is, by its boundary link's source: its page's kind line, its tag in the vineyard search
VINEYARD_KINDS = {"inao-pc": "INAO climat", "chablis-pc": "Chablis climat", "lieu_dit": "lieu-dit", "custom": "drawn",
                  "champagne_cru": "cru village"}


def vineyard_kind(boundary):
    """"INAO climat" (vineyard:inao-pc:...), "Chablis climat" (vineyard:chablis-pc:..., from its cahier des charges and
    the cadastre), "lieu-dit" (the cadastre's), "drawn" (in the app), "cru village" (Champagne's), "Weinlagen" (another
    vineyard: source file: Weinlagen-info's), or None (no outline)"""
    if not boundary or ":" not in boundary:
        return None
    source, rest = boundary.split(":", 1)
    if source == "vineyard":
        region = rest.split(":", 1)[0]
        return VINEYARD_KINDS.get(region, "Weinlagen") if region in ("inao-pc", "chablis-pc") else "Weinlagen"
    return VINEYARD_KINDS.get(source)


def vineyard_label(v, kind=False):
    """"Côte de Beaune - Meursault - Les Perrières": the vineyard's place and name, then its rank; a cru's name without
    its village and rank, said once after it: "Volnay - Les Caillerets (1er)". With kind (the vineyard search, where
    several can share a name), what its outline is too: "Volnay - Les Caillerets (1er · INAO climat)", "Santenay -
    Beaurepaire (80% 1er · lieu-dit)", "Meursault - Les Perrières (Weinlagen)"."""
    from crus import RANK_TAG, lieu_cru, short_name, vineyard_level
    source = vineyard_kind(v.boundary)
    level = vineyard_level(v)
    rank = RANK_TAG[level] if level else None
    if source == "lieu-dit":  # partly in a cru: its share ("80% 1er"), up to the next 5%
        c = lieu_cru(v.boundary.split(":", 1)[1])
        pct = -(-round(c["cru_share"] * 100) // 5) * 5 if c else 0
        rank = f"{pct}% {RANK_TAG[c['cru']]}" if c and pct < 100 else (RANK_TAG[c["cru"]] if c else None)
    name = short_name(v.name) if level else v.name
    tags = " · ".join(t for t in (rank, source if kind else None) if t)
    name = f"{name} ({tags})" if tags else name
    return " - ".join(p for p in (v.sub_region, v.village, name) if p and str(p).strip()) or name
