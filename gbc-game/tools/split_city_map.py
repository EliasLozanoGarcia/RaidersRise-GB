"""Genera los mapas de ciudad a partir de maps/Level-City.tmx.

El proceso es incremental: solo escribe los nueve fragmentos cuando cambia el
TMX, la configuración o los archivos generados. Cada fragmento mide como
máximo 32x32 y comparte tres tiles con sus vecinos.

Uso:
    python tools/split_city_map.py
    python tools/split_city_map.py --overlap 4
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
import xml.etree.ElementTree as ET
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_TMX = ROOT / "maps" / "Level-City.tmx"
DEFAULT_OUT = ROOT / "maps"
CHUNK_SIZE = 32
CHUNK_COUNT = 3
FORMAT_VERSION = 2

FLIP_H = 0x80000000
FLIP_V = 0x40000000
FLIP_D = 0x20000000
GID_MASK = 0x1FFFFFFF


def signed32(value: int) -> int:
    return struct.unpack("<i", struct.pack("<I", value & 0xFFFFFFFF))[0]


def read_layer(root: ET.Element, name: str) -> list[list[int]]:
    layer = next((node for node in root.findall("layer") if node.get("name") == name), None)
    if layer is None:
        raise ValueError(f"El TMX no contiene la capa {name!r}")
    data = layer.find("data")
    if data is None or data.get("encoding") != "csv" or not data.text:
        raise ValueError(f"La capa {name!r} no usa datos CSV")
    width = int(layer.get("width", root.get("width", "0")))
    values = [int(value.strip()) for value in data.text.replace("\n", "").split(",") if value.strip()]
    height = math.ceil(len(values) / width)
    if len(values) != width * height:
        raise ValueError(f"La capa {name!r} tiene datos incompletos")
    return [values[y * width:(y + 1) * width] for y in range(height)]


def engine_tile(raw_gid: int) -> int:
    """Convierte un GID de Tiled al formato CSV usado por el runtime."""
    if raw_gid == 0:
        return -1
    flags = raw_gid & (FLIP_H | FLIP_V | FLIP_D)
    if flags & FLIP_D:
        return -1
    gid = raw_gid & GID_MASK
    # El tileset del juego usa IDs locales empezando en cero.
    return signed32(flags | ((gid - 1) & GID_MASK))


def spans(length: int, overlap: int) -> list[tuple[int, int]]:
    if length <= 0:
        raise ValueError("El mapa debe tener dimensiones positivas")
    if not 2 <= overlap <= 6:
        raise ValueError("El solape debe estar entre 2 y 6 tiles")
    step = CHUNK_SIZE - overlap
    count = max(1, math.ceil((length - overlap) / step))
    if count != CHUNK_COUNT:
        raise ValueError(f"La dimensión {length} requiere {count} trozos; se esperaban {CHUNK_COUNT}")
    starts = [min(i * step, length - CHUNK_SIZE) for i in range(count)]
    return [(start, min(start + CHUNK_SIZE, length)) for start in starts]


def crop(layer: list[list[int]], x0: int, y0: int, x1: int, y1: int) -> list[list[int]]:
    return [row[x0:x1] for row in layer[y0:y1]]


def write_csv(path: Path, layer: list[list[int]]) -> None:
    path.write_text("\n".join(",".join(str(value) for value in row) for row in layer) + "\n", encoding="utf-8")


def rect(obj: ET.Element) -> list[int]:
    return [round(float(obj.get(key, "0"))) for key in ("x", "y", "width", "height")]


def intersects(a: list[int], b: tuple[int, int, int, int]) -> bool:
    return a[0] < b[0] + b[2] and a[0] + a[2] > b[0] and a[1] < b[1] + b[3] and a[1] + a[3] > b[1]


def center_chunk(r: list[int], x_spans: list[tuple[int, int]], y_spans: list[tuple[int, int]]) -> int:
    cx, cy = r[0] + r[2] / 2, r[1] + r[3] / 2
    for row, (y0, y1) in enumerate(y_spans):
        for col, (x0, x1) in enumerate(x_spans):
            if x0 * 8 <= cx < x1 * 8 and y0 * 8 <= cy < y1 * 8:
                return row * 3 + col + 1
    return 1


def local_rect(r: list[int], x0: int, y0: int) -> list[int]:
    return [r[0] - x0 * 8, r[1] - y0 * 8, r[2], r[3]]


def build_logic(root: ET.Element, chunk: int, x0: int, y0: int, x1: int, y1: int,
                x_spans: list[tuple[int, int]], y_spans: list[tuple[int, int]]) -> dict:
    bounds = (x0 * 8, y0 * 8, (x1 - x0) * 8, (y1 - y0) * 8)
    logic = {"start": None, "end": None, "spawners": [], "customSpawners": [], "transitions": [],
             "city": True, "cityChunk": chunk, "origin": [x0, y0]}
    groups = root.findall("objectgroup")
    for group in groups:
        for obj in group.findall("object"):
            name = obj.get("name", "")
            r = rect(obj)
            if "-" in name and all(part.isdigit() for part in name.split("-", 1)):
                source, target = (int(part) for part in name.split("-", 1))
                if chunk not in (source, target) or not intersects(r, bounds):
                    continue
                destination = target if chunk == source else source
                logic["transitions"].append({"to": f"Level-City-{destination}", "from": name,
                                              "rect": local_rect(r, x0, y0)})
                continue
            owner = center_chunk(r, x_spans, y_spans)
            if owner != chunk:
                continue
            local = local_rect(r, x0, y0)
            if name == "Start":
                logic["start"] = local
            elif name == "End":
                logic["end"] = local
            elif name == "EnemiSpawner":
                logic["spawners"].append(local)
            elif name.startswith("EnemiSpawner_"):
                enemy = {"Slug": "slime", "SlugBig": "bigSlime", "Bee": "bee"}.get(name[len("EnemiSpawner_"):])
                if enemy is None:
                    raise ValueError(f"Tipo de spawner desconocido: {name}")
                entry = {"x": local[0], "y": local[1], "w": local[2], "h": local[3], "type": enemy}
                if enemy in ("slime", "bee"):
                    entry.update(waveBaseCount=5, waveIncrement=1)
                logic["customSpawners"].append(entry)
    return logic


def digest(tmx: Path, overlap: int) -> str:
    h = hashlib.sha256(tmx.read_bytes())
    h.update(f"{FORMAT_VERSION}:{CHUNK_SIZE}:{overlap}".encode())
    return h.hexdigest()


def generate(tmx: Path, out: Path, overlap: int) -> bool:
    manifest_path = out / "Level-City_Split.json"
    current_digest = digest(tmx, overlap)
    if manifest_path.exists():
        try:
            if json.loads(manifest_path.read_text(encoding="utf-8")).get("sourceDigest") == current_digest:
                print("Level-City: sin cambios; no se regeneran los trozos.")
                return False
        except (OSError, json.JSONDecodeError):
            pass

    root = ET.parse(tmx).getroot()
    width, height = int(root.get("width", "0")), int(root.get("height", "0"))
    x_spans, y_spans = spans(width, overlap), spans(height, overlap)
    fondo = read_layer(root, "Fondo")
    items = read_layer(root, "Items")
    for row, (y0, y1) in enumerate(y_spans):
        for col, (x0, x1) in enumerate(x_spans):
            chunk = row * 3 + col + 1
            name = f"Level-City-{chunk}"
            write_csv(out / f"{name}_Fondo.csv", crop([[engine_tile(v) for v in r] for r in fondo], x0, y0, x1, y1))
            write_csv(out / f"{name}_Items.csv", crop([[engine_tile(v) for v in r] for r in items], x0, y0, x1, y1))
            logic = build_logic(root, chunk, x0, y0, x1, y1, x_spans, y_spans)
            (out / f"{name}_Logic.json").write_text(json.dumps(logic, separators=(",", ":")), encoding="utf-8")

    manifest = {"source": str(tmx.relative_to(ROOT)), "sourceDigest": current_digest, "chunkSize": CHUNK_SIZE,
                "overlap": overlap, "origins": [[x, y] for y, _ in y_spans for x, _ in x_spans]}
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Level-City: generados 9 trozos de {CHUNK_SIZE}x{CHUNK_SIZE} con solape {overlap}.")
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tmx", type=Path, default=DEFAULT_TMX)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--overlap", type=int, default=3)
    args = parser.parse_args()
    generate(args.tmx, args.out, args.overlap)


if __name__ == "__main__":
    main()
