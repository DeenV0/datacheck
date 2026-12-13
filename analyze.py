import argparse
import csv
import json
from pathlib import Path


def read_rows(stream):
    reader = csv.reader(stream, strict=True)
    rows = ([v.strip() for v in row] for row in reader)
    rows = (row for row in rows if row and (len(row) > 1 or row[0]))
    header = next(rows, [])
    if not header or not all(header) or len(header) != len(set(header)):
        raise ValueError("Expected unique, non-empty column names")
    for index, row in enumerate(rows, 2):
        if len(row) != len(header):
            raise ValueError(f"Record {index}: expected {len(header)} fields")
        yield dict(zip(header, row))


def analyze(stream):
    seen = set()
    duplicates = []
    missing = {}
    total = 0
    for total, row in enumerate(read_rows(stream), 1):
        key = tuple(row.values())
        if key in seen:
            duplicates.append(total + 1)
        seen.add(key)
        for name, value in row.items():
            missing[name] = missing.get(name, 0) + (value == "")
    if not total:
        raise ValueError("No data rows")
    return dict(rows=total, columns=len(missing),
                duplicate_records=duplicates, missing=missing)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description="Generate a local CSV report as JSON.")
    cli.add_argument("file", type=Path, nargs="?", default=Path("sample.csv"))
    cli.add_argument("-o", "--output", type=Path, help="New JSON file, must not already exist")
    args = cli.parse_args()
    try:
        with args.file.open(encoding="utf-8-sig", newline="") as stream:
            report = json.dumps(analyze(stream), indent=2, ensure_ascii=False)
        if args.output:
            with args.output.open("x", encoding="utf-8") as output:
                output.write(report + "\n")
        else:
            print(report)
    except (OSError, ValueError, csv.Error) as error:
        cli.error(str(error))
