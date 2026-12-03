"""Facts the map needs that come from setting one outline against another, worked out once on the computer that
builds the shape store (geo_scripts/build_shapes.py runs this at its end) and written into the store's own files, so
the app reads them instead of working them out at each start (and the map pack ships them):

- each cadastre lieu-dit's cru (lieu_dit.parquet's details: "cru", "cru_name", "cru_share"; crus.compute_lieu_levels);
- each vineyard's lieux-dits (vineyard.parquet's "lieux" column: [[lieu_dit store id, share], ...]; lieux_dits.shares).

A store without them still works: the app works them out itself (crus._lieu_levels, lieux_dits.containing).

    python app/api/store_facts.py --geo-dir data/geo
"""
import argparse
import json
import os
import time

import crus
import lieux_dits


def _rewrite(path, table, key):
    """The file again with the table's columns and `key` added to its schema metadata (its geo metadata kept)"""
    import pyarrow.parquet as pq
    meta = dict(table.schema.metadata or {})
    meta[key] = time.strftime("%Y-%m-%d").encode()
    table = table.replace_schema_metadata(meta)
    pq.write_table(table, path + ".tmp", compression="zstd", row_group_size=64)  # the store's (build_shapes.py)
    os.replace(path + ".tmp", path)


def lieu_crus(shapes_dir, log=print):
    """Each lieu-dit's cru into lieu_dit.parquet's details; the number of lieux-dits in a cru"""
    import pyarrow as pa
    import pyarrow.parquet as pq
    path = os.path.join(shapes_dir, "lieu_dit.parquet")
    if not os.path.exists(path):
        log("lieu_dit: not in the store")
        return 0
    started = time.time()
    levels = crus.compute_lieu_levels(shapes_dir)
    table = pq.read_table(path)
    details = []
    for sid, d in zip(table["source_id"].to_pylist(), table["details"].to_pylist()):
        d = {k: v for k, v in (json.loads(d) if d else {}).items() if k not in ("cru", "cru_name", "cru_share")}
        if sid in levels:
            level, name, share = levels[sid]
            d.update(cru=level, cru_name=name, cru_share=share)
        details.append(json.dumps(d, ensure_ascii=False) if d else None)
    table = table.set_column(table.schema.get_field_index("details"), "details", pa.array(details, pa.string()))
    _rewrite(path, table, crus.FACTS_KEY)
    log(f"lieu_dit: {len(levels)} lieux-dits in a grand or premier cru ({time.time() - started:.0f} s)")
    return len(levels)


def vineyard_lieux(shapes_dir, log=print):
    """Each vineyard's lieux-dits into vineyard.parquet's "lieux" column; the number of vineyards in one at least"""
    import numpy as np
    import pyarrow as pa
    import pyarrow.parquet as pq
    import shapely
    path, lieu_path = os.path.join(shapes_dir, "vineyard.parquet"), os.path.join(shapes_dir, "lieu_dit.parquet")
    if not (os.path.exists(path) and os.path.exists(lieu_path)):
        log("vineyard: no vineyards or no lieux-dits in the store")
        return 0
    started = time.time()
    lieux = pq.read_table(lieu_path, columns=["source_id", "name", "display"]).to_pydict()
    keep = [i for i, n in enumerate(lieux["name"]) if n and n.strip()]  # the app's lieux-dits (geo._lieux_dits)
    ids = [lieux["source_id"][i] for i in keep]
    shapes = shapely.make_valid(shapely.from_wkb(np.array([lieux["display"][i] for i in keep], dtype=object)))
    tree = shapely.STRtree(shapes)
    table = pq.read_table(path)
    # the full outline, as the app's geo.outline reads it (the display one where there's none)
    full = table["geometry"].to_pylist() if "geometry" in table.column_names else table["display"].to_pylist()
    vines = shapely.make_valid(shapely.from_wkb(np.array(full, dtype=object)))
    found = [json.dumps([[ids[i], share] for i, share in lieux_dits.shares(v, tree, shapes)]) for v in vines]
    if "lieux" in table.column_names:
        table = table.drop_columns(["lieux"])
    table = table.append_column("lieux", pa.array(found, pa.string()))
    _rewrite(path, table, lieux_dits.FACTS_KEY)
    n = sum(1 for f in found if f != "[]")
    log(f"vineyard: {n} of {len(found)} vineyards in a lieu-dit ({time.time() - started:.0f} s)")
    return n


def main(geo_dir, log=print):
    shapes_dir = os.path.join(geo_dir, "shapes")
    lieu_crus(shapes_dir, log)
    vineyard_lieux(shapes_dir, log)
    # the manifest rewritten: a running app forgets what it read from the store (geo.fresh)
    manifest_path = os.path.join(shapes_dir, "manifest.json")
    if os.path.exists(manifest_path):
        with open(manifest_path) as f:
            manifest = json.load(f)
        manifest.setdefault("lieu_dit", {})["facts"] = time.strftime("%Y-%m-%d %H:%M:%S")
        with open(manifest_path, "w") as f:
            json.dump(manifest, f, indent=2, sort_keys=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    import paths
    parser.add_argument("--geo-dir", default=paths.GEO_DIR, help="the folder holding shapes/ (the app's GEO_DIR)")
    main(parser.parse_args().geo_dir)
