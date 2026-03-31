#!/usr/bin/env node
/**
 * Loads each processed HTML file, runs the CSV export script,
 * and saves the resulting CSV to disk.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { chromium } from "playwright";
import { fileURLToPath, pathToFileURL } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

async function main() {
  const args = process.argv.slice(2);
  const inputDirArg = args.find((a) => a.startsWith("--input-dir="));
  const outputDirArg = args.find((a) => a.startsWith("--output-dir="));

  const inputDir = inputDirArg ? inputDirArg.split("=")[1] : "processed";
  const outputDir = outputDirArg ? outputDirArg.split("=")[1] : null;

  const inputPath = join(ROOT, inputDir);
  if (!existsSync(inputPath)) {
    console.error(`Input directory not found: ${inputPath}`);
    process.exit(1);
  }

  const csvScript = readFileSync(join(ROOT, "csv-export.js"), "utf-8");

  const htmlFiles = readdirSync(inputPath)
    .filter((f) => f.endsWith(".html"))
    .sort();

  if (htmlFiles.length === 0) {
    console.log(`No HTML files found in ${inputDir}.`);
    return;
  }

  const csvOutputDir = outputDir ? join(ROOT, outputDir) : join(ROOT, inputDir);

  console.log(`Found ${htmlFiles.length} HTML file(s). Starting browser...`);
  const browser = await chromium.launch({ headless: true });

  for (const file of htmlFiles) {
    const htmlPath = join(inputPath, file);

    let page;
    try {
      page = await browser.newPage();
      const fileUrl = pathToFileURL(htmlPath).href;
      await page.goto(fileUrl, { waitUntil: "domcontentloaded", timeout: 120000 });

      const result = await page.evaluate(
        ([script, filename]) => (0, eval)("(" + script + ")(" + JSON.stringify(filename) + ")"),
        [csvScript, file]
      );

      if (result.csv) {
        const csvPath = join(csvOutputDir, result.filename);
        writeFileSync(csvPath, result.csv, "utf-8");
        console.log(`  ✓ ${file} → ${result.filename} (${result.rowCount} rows)`);
      } else {
        console.log(`  ○ ${file} (no pills, skipped)`);
      }
    } catch (err) {
      console.error(`  ✗ ${file}: ${err.message}`);
    } finally {
      await page?.close?.();
    }
  }

  await browser.close();
  console.log("Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
