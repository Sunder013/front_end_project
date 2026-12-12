import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
const base = process.env.E2E_BASE_URL || "http://127.0.0.1:5173";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname))
  throw new Error("Capture is restricted to a local demonstration.");
const executablePath =
  process.env.CHROME_PATH ||
  (process.platform === "win32"
    ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    : undefined);
const browser = await chromium.launch({ headless: true, executablePath });
const out = path.resolve("../docs/screenshots");
await fs.mkdir(out, { recursive: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 840 },
  });
  await page.goto(base + "/login");
  await page.getByRole("button", { name: "Explore as Admin" }).click();
  await page.waitForURL("**/app");
  await page.getByLabel("Chart time range").waitFor();
  await page.screenshot({ path: path.join(out, "demo-01-overview.png") });
  await page.goto(base + "/app/demo");
  await page.getByRole("button", { name: "Run slow endpoint" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Model prediction: anomaly").waitFor();
  await page.screenshot({ path: path.join(out, "demo-02-finding.png") });
  await dialog.getByRole("button", { name: "Review approval" }).click();
  await dialog
    .getByLabel("Decision reason")
    .fill("Reviewed the synthetic latency and error pattern.");
  await dialog.getByRole("button", { name: "Confirm approval" }).click();
  await dialog.getByText("resolved", { exact: true }).waitFor();
  await page.screenshot({ path: path.join(out, "demo-03-resolved.png") });
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page.goto(base + "/app/audit");
  await page.locator("tbody").waitFor();
  await page.screenshot({ path: path.join(out, "demo-04-audit.png") });
  console.log("Captured four real local workflow frames.");
} finally {
  await browser.close();
}
