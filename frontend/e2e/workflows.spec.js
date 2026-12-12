import { test, expect } from "@playwright/test";
async function login(page, role) {
  await page.goto("/login");
  await page.getByRole("button", { name: `Explore as ${role}` }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(
    page.getByRole("heading", {
      name:
        role === "Admin" ? "Security overview" : "Your security, at a glance",
      exact: true,
    }),
  ).toBeVisible();
}
test("admin creates real ML finding, approves and inspects audit", async ({
  page,
}) => {
  await login(page, "Admin");
  await page.getByRole("link", { name: "Run a scenario", exact: true }).click();
  await page.getByRole("button", { name: "Run traffic spike" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Model prediction: anomaly");
  await dialog.getByRole("button", { name: "Review approval" }).click();
  await dialog
    .getByLabel("Decision reason")
    .fill("Reviewed demonstration throughput anomaly");
  await dialog.getByRole("button", { name: "Confirm approval" }).click();
  await expect(page.getByRole("status")).toContainText("Decision recorded");
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("link", { name: "Audit Log", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Audit trail" }),
  ).toBeVisible();
  await expect(page.locator("tbody")).toContainText(
    /approved|decision|action/i,
  );
});
test("user journey, persisted profile and server authorization denial", async ({
  page,
}) => {
  await login(page, "User");
  await expect(
    page.getByRole("link", { name: "Demo Control", exact: true }),
  ).toHaveCount(0);
  await page.goto("/app/settings");
  await page.getByLabel("Display name").fill("Demo Learner");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status")).toContainText("saved");
  await page.reload();
  await expect(page.getByLabel("Display name")).toHaveValue("Demo Learner");
  const result = await page.evaluate(async () => {
    const token = sessionStorage.getItem("sentriova-demo");
    const r = await fetch("/api/simulate", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ scenario: "traffic_spike" }),
    });
    return r.status;
  });
  expect(result).toBe(403);
  await page.goto("/app/audit");
  await expect(
    page.getByText("This view requires administrator access"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});
test("local workspace redirects the email verification route to sign-in", async ({ page }) => {
  await page.goto("/verify");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Sign in to workspace" })).toBeEnabled();
  await expect(page.getByLabel("Verification code")).toHaveCount(0);
  await expect(page.getByText("accounts are saved on this computer")).toHaveCount(0);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  await expect(page.getByText("accounts are saved on this computer")).toHaveCount(0);
});

test("admin re-verifies a denial and retries only while its signal is active", async ({ page }) => {
  await login(page, "Admin");
  await page.goto("/app/demo");
  const dialog = page.getByRole("dialog");
  async function deny(reason) {
    await dialog.getByRole("button", { name: "Deny response" }).click();
    await dialog.getByLabel("Decision reason").fill(reason);
    await dialog.getByRole("button", { name: "Confirm denial" }).click();
    await expect(dialog.getByText("denied", { exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Run traffic spike" }).click();
  await deny("Original browser denial");
  await dialog.getByRole("button", { name: "Re-verify Incident" }).click();
  await expect(dialog.getByText("Issue still active")).toBeVisible();
  await expect(dialog.getByText("Checked at", { exact: false })).toBeVisible();
  await expect(dialog.getByText("Latest reading at", { exact: false })).toBeVisible();
  let requests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/request-approval")) requests += 1;
  });
  await dialog.getByRole("button", { name: "Request Approval Again" }).dblclick();
  await expect(dialog.getByRole("button", { name: "Review approval" })).toBeVisible();
  expect(requests).toBe(1);
  await dialog.getByRole("button", { name: "Review approval" }).click();
  await dialog.getByLabel("Decision reason").fill("Verified again in the browser");
  await dialog.getByRole("button", { name: "Confirm approval" }).click();
  await expect(dialog.getByText("resolved", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Run slow endpoint" }).click();
  await deny("Normal-reading test");
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Reset simulation" }).click();
  await dialog.getByRole("button", { name: "Reset simulation" }).click();
  await expect(page.getByRole("status")).toContainText("Simulation returned to baseline");
  await page.goto("/app/incidents");
  const deniedRow = page.getByRole("row").filter({ hasText: "Endpoint latency degradation" }).filter({ hasText: "denied" });
  await deniedRow.getByRole("button", { name: "Open Endpoint latency degradation" }).first().click();
  await dialog.getByRole("button", { name: "Re-verify Incident" }).click();
  await expect(dialog.getByText("No action needed")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Request Approval Again" })).toHaveCount(0);

  await page.goto("/app/audit");
  await expect(page.locator("tbody")).toContainText("action.approval requested");
  await expect(page.locator("tbody")).toContainText("Original browser denial");
});

for (const role of ["Admin", "User"]) {
  test(`${role} sidebar keeps the profile visible and all links reachable`, async ({ page }) => {
    await page.setViewportSize({ width: 1520, height: 730 });
    await login(page, role);
    const sidebar = page.getByRole("complementary", { name: "Workspace navigation" });
    const profile = sidebar.getByRole("button", {
      name: role === "Admin" ? /Administrator/ : /Workspace member/,
    });
    const settings = sidebar.getByRole("link", {
      name: role === "Admin" ? "Settings" : "My Profile",
      exact: true,
    });

    await expect(profile).toBeInViewport({ ratio: 1 });
    await expect(settings).toBeInViewport({ ratio: 1 });
    const navigation = sidebar.locator("nav a");
    await expect(navigation).toHaveCount(role === "Admin" ? 8 : 4);
    for (const link of await navigation.all()) {
      await expect(link).toBeInViewport({ ratio: 1 });
    }
    await expect(sidebar.locator(".environment-card")).toBeInViewport({ ratio: 1 });

    await page.setViewportSize({ width: 390, height: 520 });
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(profile).toBeInViewport({ ratio: 1 });
    await settings.focus();
    await expect(settings).toBeInViewport({ ratio: 1 });
    await expect(profile).toBeInViewport({ ratio: 1 });
    await profile.click();
    await expect(page).toHaveURL(/\/app\/settings$/);
  });

  test(`${role} Overview animates the teal dot and honors reduced motion`, async ({ page }) => {
    await login(page, role);
    const dot = page.locator(".engine-orbit .orbit-dot");
    await expect(dot).toBeVisible();
    const movement = await dot.evaluate(async (element) => {
      const animation = element.getAnimations()[0];
      animation.pause();
      await animation.ready;
      function angleAt(time) {
        animation.currentTime = time;
        const matrix = new DOMMatrix(getComputedStyle(element).transform);
        return Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
      }
      const from = angleAt(0);
      const quarter = angleAt(1500);
      return {
        angle: (quarter - from + 360) % 360,
        duration: animation.effect.getTiming().duration,
        infinite: animation.effect.getTiming().iterations === Infinity,
        center: getComputedStyle(element.parentElement.querySelector("svg")).transform,
      };
    });
    expect(movement.duration).toBe(6000);
    expect(movement.angle).toBeCloseTo(90, 1);
    expect(movement.infinite).toBe(true);
    expect(movement.center).toBe("none");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(dot).toHaveCSS("animation-name", "none");
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator(".trend-chart").hover({ position: { x: 500, y: 100 } });
    await page.setViewportSize({ width: 390, height: 1000 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
}
