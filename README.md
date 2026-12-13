# DataCheck

Audit a CSV export before importing it into a dashboard. The tool reports row and column counts, missing cells per column and duplicate record numbers. It never edits the input.

## Sample

The fictional sample has four data rows. Record 4 repeats record 3. There are two blank team cells and one blank name. Numbers are logical CSV records starting at 1 for the header, excluding blank lines. Matching is case sensitive, after trimming outer whitespace. The first occurrence is not counted as a duplicate. Empty strings count as missing. Zero and NA are literal values.

Duplicate detection stores unique rows in memory. Split very large files with care as duplicates across files will be missed.

## Run locally

Python 3.10 or later, standard library only. Open a terminal in this directory.

    python analyze.py sample.csv
    python analyze.py sample.csv -o report.json
    python -m unittest -v

Replace sample.csv with your own UTF-8 comma-separated file. Quoted fields and UTF-8 BOM are supported. Headers must be unique and nonempty. All records must match the header width. Surrounding whitespace is trimmed. Invalid input exits with a diagnostic. Output files must be new to avoid overwriting data.
