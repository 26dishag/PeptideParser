#!/usr/bin/env node
/**
 * Loads each HTML file in a headless browser, runs selection.js,
 * and saves the modified HTML back to disk.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { chromium } from "playwright";
import { fileURLToPath, pathToFileURL } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

async function main() {
  const args = process.argv.slice(2);
  const outputDirArg = args.find((a) => a.startsWith("--output-dir="));
  const outputDir = outputDirArg
    ? outputDirArg.split("=")[1]
    : null;

  const selectionScript = readFileSync(join(ROOT, "selection.js"), "utf-8");

  const htmlFiles = readdirSync(ROOT)
    .filter((f) => f.endsWith(".html") && f.startsWith("AllGenes_"))
    .sort();

  if (htmlFiles.length === 0) {
    console.log("No HTML files found.");
    return;
  }

  console.log(`Found ${htmlFiles.length} HTML file(s). Starting browser...`);
  const browser = await chromium.launch({ headless: true });

  for (const file of htmlFiles) {
    const inputPath = join(ROOT, file);
    const outputPath = outputDir
      ? join(ROOT, outputDir, file)
      : inputPath;

    let page;
    try {
      page = await browser.newPage();
      const fileUrl = pathToFileURL(inputPath).href;
      await page.goto(fileUrl, { waitUntil: "domcontentloaded", timeout: 120000 });

      await page.evaluate(selectionScript);

      const modifiedHtml = await page.content();
      if (outputDir) {
        if (!existsSync(join(ROOT, outputDir))) {
          mkdirSync(join(ROOT, outputDir), { recursive: true });
        }
      }
      writeFileSync(outputPath, modifiedHtml, "utf-8");

      console.log(`  ✓ ${file}`);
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
