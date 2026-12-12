import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";
import fs from "node:fs/promises";
import path from "node:path";
const base =
  process.env.E2E_BASE_URL || process.argv[2] || "http://127.0.0.1:5173";
const chrome = await launch({
  chromePath:
    process.env.CHROME_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  chromeFlags: ["--headless=new", "--no-first-run", "--disable-extensions"],
});
try {
  const results = await lighthouse(base, {
    port: chrome.port,
    output: ["json", "html"],
    onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
    logLevel: "error",
  });
  const out = path.resolve("../docs");
  await fs.mkdir(out, { recursive: true });
  await fs.writeFile(
    path.join(out, "lighthouse-landing.json"),
    results.report[0],
  );
  await fs.writeFile(
    path.join(out, "lighthouse-landing.html"),
    results.report[1],
  );
  console.log(
    JSON.stringify(
      Object.fromEntries(
        Object.entries(results.lhr.categories).map(([k, v]) => [
          k,
          Math.round(v.score * 100),
        ]),
      ),
    ),
  );
} finally {
  await chrome.kill();
}
