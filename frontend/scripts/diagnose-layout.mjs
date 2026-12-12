import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_PATH ||
    (process.platform === "win32"
      ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
      : undefined),
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  await page.goto("http://127.0.0.1:5173/login");
  await page.getByRole("button", { name: "Explore as Admin" }).click();
  await page.waitForURL("**/app");
  for (const route of ["incidents", "ai"]) {
    await page.goto("http://127.0.0.1:5173/app/" + route);
    await page.locator("main h1").waitFor();
    await page.locator(".skeleton").first().waitFor({ state: "hidden" });
    const result = await page.evaluate(() => ({
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      elements: [...document.querySelectorAll("main *")]
        .map((e) => ({
          tag: e.tagName,
          class: e.className,
          x: e.getBoundingClientRect().x,
          right: e.getBoundingClientRect().right,
          width: e.getBoundingClientRect().width,
        }))
        .filter((e) => e.x < 0 || e.right > innerWidth + 1),
    }));
    console.log(route, JSON.stringify(result));
    await page.screenshot({
      path: "../docs/screenshots/diagnostic-" + route + ".png",
      fullPage: true,
    });
  }
} finally {
  await browser.close();
}
