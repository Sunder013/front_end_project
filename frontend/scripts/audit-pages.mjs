import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs/promises";
import path from "node:path";

const base = process.env.E2E_BASE_URL || "http://127.0.0.1:5173";
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === "win32"
    ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    : undefined);
const browser = await chromium.launch({ headless: true, executablePath });
const results = [];
async function inspect(page, label, width, theme) {
  await page.setViewportSize({ width, height: 1000 });
  await page.locator(".skeleton").first().waitFor({ state: "hidden" });
  const checks = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > innerWidth,
  );
  results.push({
    label,
    width,
    theme,
    overflow,
    violations: checks.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        summary: n.failureSummary,
      })),
    })),
  });
}
try {
  for (const role of ["Admin", "User"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(base + "/login");
    await page.getByRole("button", { name: "Explore as " + role }).click();
    await page.waitForURL("**/app");
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await page
          .getByRole("button", { name: "Switch to light theme" })
          .click();
      for (const route of role === "Admin"
        ? ["incidents", "ai", "approvals", "demo", "audit", "settings"]
        : ["alerts", "activity", "settings"]) {
        await page.goto(base + "/app/" + route);
        await page.locator("main h1").waitFor();
        for (const width of [390, 1440])
          await inspect(page, role + "/" + route, width, theme);
      }
    }
    await context.close();
  }
  const context = await browser.newContext();
  const page = await context.newPage();
  for (const route of ["", "login", "register", "verify", "forgot", "reset"]) {
    await page.goto(base + "/" + route);
    for (const width of [390, 1440])
      await inspect(page, "public/" + route, width, "dark");
  }
  await context.close();
} finally {
  await browser.close();
  await fs.writeFile(
    path.resolve("../docs/qa-pages.json"),
    JSON.stringify(results, null, 2),
  );
}
const summary = {
  views: results.length,
  overflowViews: results.filter((r) => r.overflow).length,
  violations: results.reduce((sum, r) => sum + r.violations.length, 0),
};
console.log(JSON.stringify(summary));
if (summary.overflowViews || summary.violations) process.exitCode = 1;
