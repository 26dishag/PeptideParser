# Automated HTMLs Selection Runner

Runs `selection.js` on each HTML file via a headless browser, then saves the modified HTML.

## Setup

```bash
npm install
```

This installs Playwright and downloads Chromium. If browsers fail to install, run:

```bash
npx playwright install chromium
```

## Usage

**Process all HTML files (overwrites in place):**
```bash
NODE_OPTIONS=--max-old-space-size=4096 node run-selection.js
```

**Write to a separate folder instead:**
```bash
NODE_OPTIONS=--max-old-space-size=4096 node run-selection.js --output-dir=processed
```

### Run CSV export (on processed files)

Extracts pill data from processed HTML and saves CSV files:

```bash
NODE_OPTIONS=--max-old-space-size=4096 node run-csv-export.js
```

- Reads from `processed/` by default (`--input-dir=other` to change)
- Writes CSVs to the same folder (`--output-dir=csvs` to change)

The `NODE_OPTIONS` increases Node's memory limit for the large (~185MB) HTML files.
