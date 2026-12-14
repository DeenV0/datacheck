# DataCheck 3.0

[Open DataCheck](https://kaivo.info.vn/datacheck/) · [Tiếng Việt](https://kaivo.info.vn/vi/datacheck/)

Inspect a dataset before importing it into a dashboard. The browser app reads files on your device. It starts with fictional support tickets and makes no network requests for processing.

Choose **Issues CSV** for a correction checklist. Record numbers start at 1 after the header in the current working copy. Each missing value or outlier gets a column entry. Duplicate flags apply to the whole record. Export before cleaning if you need original positions.

## Worked audit · 16 sample records

| Record | Finding | Decision |
| --- | --- | --- |
| T003 and T005 | Each occurs twice | Keep the first copy of each |
| T008 | 185 minutes and an empty team field | Keep the duration and request confirmation of the team |
| T010 | Missing duration | Use the numeric median only in the cleaned copy |

[Review the 14-row result](https://kaivo.info.vn/case-studies/#datacheck) · [Inspect the sample](datacheck/ui.js)

## A quick exercise

1. Open the sample and inspect the **minutes** distribution. The 185-minute ticket is unusual. Check it before changing anything.
2. In **Rows**, filter for duplicates. The first copy of each repeated record is retained.
3. In **Clean**, choose the numeric median rule. Review the before/after counts, then apply. The sample shrinks from 16 to 14 rows. The missing team remains blank.
4. Export the working copy as CSV or JSON. Use **Print / PDF** and select **Save as PDF** for a column-level report. Restore the original from Clean or open another file. Data is held in memory and is lost on refresh.

## What the numbers mean

- The score is a heuristic, rounded to a whole number. It gives 60 points for complete cells and 40 for unique rows, in proportion to each rate. It cannot certify accuracy.
- Missing means empty after trimming. Zero, false and the text NA are values. Whole-row matching trims surrounding whitespace and is case sensitive.
- Type inference considers all nonempty values. Numeric, boolean and ISO date values must be consistent. Mixed columns and leading-zero IDs are text.
- Numeric columns with four or more values use linearly interpolated quartiles. Values outside Q1 − 1.5 × IQR through Q3 + 1.5 × IQR are flagged and never automatically removed. IDs may also trigger this rule.
- Median imputation uses the current column before deduplication. Preview and apply operate on the current working copy. The original input file stays untouched.

## Formats and limits

UTF-8 CSV (comma, semicolon or tab), TSV, JSON arrays of flat objects and ordinary unencrypted XLSX files. The first nonempty row supplies unique headers. Only the first worksheet is read. Use values instead of formulas. Browser support covers common date-only formats, shared strings and inline strings. Formatting, macros, multiple sheets, legacy XLS, custom number formats and formula recalculation are outside the scope of this tool.

Browser limits are 5 MB per file, 16 MB of extracted workbook XML, 20,000 records, 100 columns and 300,000 cells. Use a modern browser with native deflate-raw decompression. Exports use text values, not original Excel styling or JSON types. CSV prefixes formula-like strings with an apostrophe. Use JSON for literal strings. Keep original backups, especially for long numeric identifiers.

## Local use

Open datacheck/index.html directly. The UI has no third-party scripts. The Python CLI requires Python 3.10+. Install openpyxl only for Excel input.

    python analyze.py sample.csv
    python profile_data.py sample.csv
    python profile_data.py sample.csv --clean clean.json --missing drop
    python -m pip install openpyxl
    python profile_data.py data.xlsx --clean output.json --missing median

The original analyze.py CSV command remains available. profile_data.py prints a JSON profile. The optional --clean writes a new JSON file with trimmed cells and duplicate rows removed. The missing rule defaults to keep. Existing output files are never overwritten. The Python reader uses cached Excel values only. Check formulas and only process trusted workbooks.

## Tests

    python -m unittest -v
    node test.cjs
    python -m pip install playwright openpyxl
    python -m playwright install chromium
    python browser_test.py

Browser checks cover 360 and 1280 px, workbook import, Vietnamese content, CSV and JSON downloads, restore, outlier filtering and PDF generation. GitHub Pages serves the datacheck/ directory mirrored in DeenV0.github.io.

## Rules workspace · 3.0

In Rules, mark ticket as unique and set a maximum of 120 for minutes. The sample produces three violations across three rows. Download a CSV with record numbers, column names, limits and values. Save the two rules as JSON and reload them on another export with matching column names.

Each dataset accepts up to 20 checks. Required catches blank cells. Unique flags later copies after trimming. Minimum and maximum accept finite numeric values. ISO date checks actual calendar dates. Add Required separately for missing values. Rules stay active when cleaning a working copy and reset when opening a new dataset. Loading a valid rules file replaces the current list. The overview quality score is independent of these checks.
