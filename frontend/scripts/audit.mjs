import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs/promises";
import path from "node:path";
const base = process.env.E2E_BASE_URL || "http://127.0.0.1:5173";
const out = path.resolve("../docs");
await fs.mkdir(path.join(out, "screenshots"), { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (process.platform === "win32"
      ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
      : undefined),
  headless: true,
});
const results = [];
try {
  for (const role of ["Admin", "User"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(base + "/login");
    await page.getByRole("button", { name: "Explore as " + role }).click();
    await page.waitForURL("**/app");
    await page.getByLabel("Chart time range").waitFor();
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      results.push({
        role,
        width,
        theme: "dark",
        overflow,
        violations: audit.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          description: v.description,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
      });
      if ([390, 1440].includes(width))
        await page.screenshot({
          path: path.join(
            out,
            "screenshots",
            role.toLowerCase() + "-" + width + "-dark.png",
          ),
          fullPage: true,
        });
    }
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForTimeout(150);
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      results.push({
        role,
        width,
        theme: "light",
        overflow: await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        violations: audit.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
      });
      await page.screenshot({
        path: path.join(
          out,
          "screenshots",
          role.toLowerCase() + "-" + width + "-light.png",
        ),
        fullPage: true,
      });
    }
    await context.close();
  }
} finally {
  await browser.close();
  await fs.writeFile(
    path.join(out, "qa-accessibility.json"),
    JSON.stringify(results, null, 2),
  );
}
console.log(
  JSON.stringify({
    views: results.length,
    overflowViews: results.filter((r) => r.overflow).length,
    violations: results.reduce((n, r) => n + r.violations.length, 0),
  }),
);
if (results.some((r) => r.overflow || r.violations.length))
  process.exitCode = 1;
