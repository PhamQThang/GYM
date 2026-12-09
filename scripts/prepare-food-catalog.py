"""Build a transaction that imports the selected food macros into PostgreSQL."""

import argparse
import csv
from collections import Counter
from decimal import Decimal, InvalidOperation
from itertools import batched
import json
from pathlib import Path
from tempfile import NamedTemporaryFile


CATALOG_FILE = "selected-foods-100g.csv"
SOURCES = {"vn", "usda"}
MACROS = (
    "calories_per_serving", "protein_per_serving", "carbs_per_serving", "fat_per_serving",
)
COLUMNS = (
    "id", "source", "source_food_id", "name", "name_vi", "name_en", "serving_size",
    *MACROS, "nutrients", "food_type", "category", "carbohydrate_definition",
    "source_url", "license",
)
CSV_COLUMNS = set(COLUMNS) - {"nutrients"}
OPTIONAL_TEXT = {"category"}


def decimal_literal(value: str) -> str:
    value = Decimal(value)
    if not value.is_finite() or value < 0:
        raise ValueError("Nutrient amounts must be finite and nonnegative")
    return str(value)


def quote(value: str) -> str:
    if not value:
        return "null"
    if "\0" in value:
        raise ValueError("Text contains a NUL character")
    return "'" + value.replace("'", "''") + "'"


def sql_row(row: dict[str, str]) -> str:
    slots = []
    for col in COLUMNS:
        if col in MACROS:
            slots.append(decimal_literal(row[col]))
        elif col == "nutrients":
            slots.append("'{}'::jsonb")
        else:
            if not row[col] and col not in OPTIONAL_TEXT:
                raise ValueError(f"Missing value for {col}")
            slots.append(quote(row[col]))
    return "(" + ", ".join(slots) + ")"


def read_catalog(data_dir: Path) -> tuple[list[str], Counter[str]]:
    records = []
    seen = set()
    counts = Counter()
    with (data_dir / CATALOG_FILE).open(encoding="utf-8-sig", newline="") as handle:
        rows = csv.DictReader(handle)
        headers = rows.fieldnames or []
        if len(headers) != len(set(headers)) or set(headers) != CSV_COLUMNS:
            raise ValueError(f"{CATALOG_FILE} has unexpected columns")
        for raw in rows:
            try:
                if None in raw or any(value is None for value in raw.values()):
                    raise ValueError("Incorrect number of fields")
                row = {key: val.strip() for key, val in raw.items()}
                source, key = row["source"], row["id"]
                if source not in SOURCES or key != f"{source}:{row['source_food_id']}":
                    raise ValueError("Invalid source or source identifier")
                if row["serving_size"] != "100 g":
                    raise ValueError("Expected values per 100 g")
                if key in seen:
                    raise ValueError(f"Repeated catalog ID {key}")
                records.append(sql_row(row))
                seen.add(key)
                counts[source] += 1
            except (ValueError, InvalidOperation) as exc:
                raise ValueError(f"{CATALOG_FILE}, row {rows.line_num}: {exc}") from exc
    if not records:
        raise ValueError(f"{CATALOG_FILE} contains no food records")
    return records, counts


def write_import(rows: list[str], destination: Path) -> None:
    mutable = COLUMNS[1:]
    fields = ", ".join(COLUMNS)
    changes = ", ".join(mutable)
    new_values = ", ".join(f"excluded.{key}" for key in mutable)
    stored_values = ", ".join(f"catalog.{key}" for key in mutable)
    temp_path = None
    try:
        with NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="\n", dir=destination.parent, delete=False,
        ) as stream:
            temp_path = Path(stream.name)
            stream.write("begin;\nset local standard_conforming_strings = on;\n")
            for batch in batched(rows, 500):
                stream.write(f"insert into public.food_catalog as catalog ({fields}) values\n")
                stream.write(",\n".join(batch))
                stream.write(
                    f"\non conflict (id) do update set ({changes}) = ({new_values})"
                    f"\nwhere ({stored_values}) is distinct from ({new_values});\n"
                )
            stream.write("commit;\n")
        temp_path.replace(destination)
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data_dir", type=Path, help=f"Directory containing {CATALOG_FILE}")
    parser.add_argument("output", type=Path, help="Destination SQL file")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".sql":
        parser.error("output must be an SQL file")
    try:
        rows, counts = read_catalog(args.data_dir)
        write_import(rows, args.output)
    except (OSError, ValueError) as exc:
        parser.exit(1, f"{exc}\n")
    print(json.dumps({"rows": sum(counts.values()), "by_source": counts, "output": str(args.output)}))


if __name__ == "__main__":
    main()
