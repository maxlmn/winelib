"""store_facts.py: the lieux-dits' crus and the vineyards' lieux-dits worked out once into the store's own files, then
read from there by the app (the same answers it works out itself without them)."""
import json

import pyarrow as pa
import pyarrow.parquet as pq
from shapely.geometry import box

import crus
import geo
import lieux_dits
import store_facts
from tests.conftest import write_shapes


def write_lieux(shapes_dir, rows):
    """lieu_dit.parquet as the store has it: (source_id, name, details, shape)"""
    import shapely
    write_shapes(shapes_dir, "lieu_dit", [(s, n, None, g.wkb) for s, n, _, g in rows], "vineyard")
    path = f"{shapes_dir}/lieu_dit.parquet"
    t = pq.read_table(path)
    t = t.append_column("details", pa.array([json.dumps(d) for *_, d, _ in rows], pa.string()))
    pq.write_table(t, path)


def test_facts_written_then_read(tmp_path, monkeypatch):
    shapes = str(tmp_path / "shapes")
    import os
    os.makedirs(shapes)
    write_shapes(shapes, "inao_denom", [("1", "Chambertin", None, box(4.0, 47.0, 4.01, 47.01).wkb),
                                        ("2", "Gevrey-Chambertin premier cru", None, box(4.0, 47.0, 4.03, 47.01).wkb)])
    write_lieux(shapes, [("21295:clos-de-beze", "Clos de Beze", {"commune_name": "Gevrey-Chambertin", "vines": 1.0},
                          box(4.002, 47.002, 4.008, 47.008)),
                         ("21295:en-champs", "En Champs", {"commune_name": "Gevrey-Chambertin"}, box(4.1, 47.1, 4.11, 47.11))])
    write_shapes(shapes, "vineyard", [("bourgogne:1", "Clos de Bèze", None, box(4.003, 47.003, 4.007, 47.007).wkb),
                                      ("bourgogne:2", "Nowhere", None, box(5.0, 48.0, 5.01, 48.01).wkb)], "vineyard")
    monkeypatch.setattr(geo, "SHAPES_DIR", shapes)
    geo.reset()
    try:
        computed = crus._lieu_levels()  # no facts in the store yet: worked out
        before = lieux_dits.containing(None, "vineyard:bourgogne:1")
        assert computed == {"21295:clos-de-beze": (2, "Chambertin", 1.0)}
        store_facts.main(str(tmp_path), log=lambda *a: None)
        assert crus.FACTS_KEY in pq.read_schema(f"{shapes}/lieu_dit.parquet").metadata
        details = dict(zip(*pq.read_table(f"{shapes}/lieu_dit.parquet", columns=["source_id", "details"]).to_pydict().values()))
        assert json.loads(details["21295:clos-de-beze"])["cru_name"] == "Chambertin"
        assert json.loads(details["21295:en-champs"]) == {"commune_name": "Gevrey-Chambertin"}  # its own details kept
        geo.reset()
        assert crus._lieu_levels() == computed  # read from the file now
        assert lieux_dits._stored() == {"bourgogne:1": [("21295:clos-de-beze", 1.0)]}
        after = lieux_dits.containing(None, "vineyard:bourgogne:1")
        assert after == before and after[0]["name"] == "Clos de Beze" and after[0]["cru"] == 2
        assert lieux_dits.containing(None, "vineyard:bourgogne:2") == []
    finally:
        monkeypatch.undo()
        geo.reset()
