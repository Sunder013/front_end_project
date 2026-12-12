import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const [base, releaseDirectory] = process.argv.slice(2);
if (!base || !releaseDirectory) throw new Error('Usage: node scripts/verify-mentor.mjs URL RELEASE_DIRECTORY');
const origin = new URL(base).origin;
assert.equal(new URL(base).hostname, '127.0.0.1');
const output = path.join(releaseDirectory, 'docs', 'screenshots');
await fs.mkdir(output, { recursive: true });
const health = await fetch(base + '/api/health').then((response) => response.json());
assert.equal(health.mode, 'demo');
assert.equal(health.quick_login, false);
const readiness = await fetch(base + '/api/ready');
assert.equal(readiness.status, 200);
const credentials = await fs.readFile(path.join(releaseDirectory, 'backend/data/admin-login.txt'), 'utf8');
const adminEmail = credentials.match(/^Email: (.+)$/m)?.[1]?.trim();
const adminPassword = credentials.match(/^Password: (.+)$/m)?.[1]?.trim();
assert.ok(adminEmail && adminPassword, 'Missing generated administrator credentials');

const executablePath = process.env.CHROME_PATH || (process.platform === 'win32'
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : undefined);
const browser = await chromium.launch({ headless: true, executablePath });
const email = `mentor-check-${Date.now()}@example.test`;
const password = 'sample-registration-password';
const checks = [];
const externalRequests = [];
const pageErrors = [];

async function newPage(width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: 950 } });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      externalRequests.push(url.origin);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  return page;
}

async function signIn(page, address, secret) {
  await page.goto(base + '/login');
  await page.getByLabel('Email address').fill(address);
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL('**/app');
  await page.locator('main h1').waitFor();
}

async function assertFits(page, route) {
  await page.goto(base + route);
  await page.locator('main h1').first().waitFor();
  await page.locator('.skeleton').first().waitFor({ state: 'hidden' });
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert.ok(fits, `Horizontal overflow on ${route} at ${page.viewportSize().width}px`);
}

try {
  const user = await newPage();
  await user.goto(base);
  await user.waitForFunction(() => {
    const video = document.querySelector('video.hero-video');
    return video?.readyState >= 2 && video.loop && video.muted && !video.paused && video.currentTime > 0;
  });
  await user.getByRole('button', { name: 'Pause animation' }).click();
  assert.equal(await user.locator('video.hero-video').evaluate((video) => video.paused), true);
  await user.getByRole('button', { name: 'Play animation' }).click();
  await user.getByRole('button', { name: 'Pause animation' }).waitFor();
  await user.screenshot({ path: path.join(output, 'mentor-home.png') });
  const reducedMotion = await newPage(390);
  await reducedMotion.emulateMedia({ reducedMotion: 'reduce' });
  await reducedMotion.goto(base);
  const reducedVideo = reducedMotion.locator('video.hero-video');
  assert.deepEqual(await reducedVideo.evaluate((video) => [video.autoplay, video.paused]), [false, true]);
  await reducedMotion.getByRole('button', { name: 'Play animation' }).click();
  await reducedMotion.getByRole('button', { name: 'Pause animation' }).waitFor();
  await reducedMotion.context().close();
  checks.push('Hero video loops muted, can be paused, and respects reduced motion');

  await user.route('**/api/health', (route) => route.fulfill({
    status: 500,
    contentType: 'text/plain',
    body: 'Proxy could not reach the API',
  }));
  await user.goto(base + '/register');
  await user.getByRole('status').filter({ hasText: 'The local API is unavailable' }).waitFor();
  assert.equal(await user.getByRole('button', { name: 'Create account', exact: true }).isDisabled(), true);
  await user.unroute('**/api/health');
  await user.getByRole('button', { name: 'Retry connection' }).click();
  await user.locator('form button[type=submit]:enabled').waitFor();
  checks.push('A failed local health check offered a working retry without cloud setup');
  await user.getByLabel('Full name').fill('Mentor Test Account');
  await user.getByLabel('Email address').fill(email);
  await user.getByLabel('Password', { exact: true }).fill(password);
  await user.locator('form button[type=submit]').click();
  await user.waitForURL('**/app');
  await user.getByRole('heading', { name: 'Your security, at a glance' }).waitFor();
  checks.push('Sample email registered and opened the User dashboard');
  const denied = await user.evaluate(async () => {
    const token = sessionStorage.getItem('sentriova-demo');
    const result = await fetch('/api/accounts', { headers: { Authorization: `Bearer ${token}` } });
    return result.status;
  });
  assert.equal(denied, 403);
  await user.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signIn(user, email, password);
  checks.push('User signed back in and was denied the administrator directory');

  const admin = await newPage();
  await signIn(admin, adminEmail, adminPassword);
  for (const overview of [admin, user]) {
    const originalViewport = overview.viewportSize();
    await overview.setViewportSize({ width: 1520, height: 730 });
    const sidebar = await overview.locator('.sidebar').evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return [...element.querySelectorAll('nav a, .environment-card, .profile-button')]
        .every((item) => {
          const rect = item.getBoundingClientRect();
          return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
        });
    });
    assert.ok(sidebar, 'Navigation and profile must fit in the sidebar at the presentation size');
    const dot = overview.locator('.engine-orbit .orbit-dot');
    assert.equal(await dot.evaluate((element) => getComputedStyle(element).animationDuration), '6s');
    await overview.setViewportSize(originalViewport);
  }
  checks.push('Admin and User navigation, environment card and profile fit the presentation viewport');
  checks.push('Both roles show the six-second Detection engine orbit in the packaged build');
  await admin.getByRole('link', { name: 'Users', exact: true }).click();
  await admin.getByLabel('Search users').fill(email);
  await admin.getByRole('cell', { name: email, exact: true }).waitFor();
  await admin.screenshot({ path: path.join(output, 'mentor-users.png') });
  checks.push('Administrator signed in and found the saved registration');

  await admin.goto(base + '/app/demo');
  await admin.getByRole('button', { name: 'Run traffic spike' }).click();
  const dialog = admin.getByRole('dialog');
  await dialog.getByText('Model prediction: anomaly').waitFor();
  await dialog.getByRole('button', { name: 'Deny response' }).click();
  await dialog.getByLabel('Decision reason').fill('Original packaged-demo denial.');
  await dialog.getByRole('button', { name: 'Confirm denial' }).click();
  await dialog.getByText('denied', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Re-verify Incident' }).click();
  await dialog.getByText('Issue still active').waitFor();
  await dialog.getByRole('button', { name: 'Request Approval Again' }).click();
  await dialog.getByRole('button', { name: 'Review approval' }).click();
  await dialog.getByLabel('Decision reason').fill('Reviewed the synthetic request spike.');
  await dialog.getByRole('button', { name: 'Confirm approval' }).click();
  await dialog.getByText('resolved', { exact: true }).waitFor();
  await admin.goto(base + '/app/audit');
  await admin.locator('tbody').getByText(/action.approved/).waitFor();
  await admin.locator('tbody').getByText('action.denied', { exact: true }).waitFor();
  await admin.locator('tbody').getByText('action.approval requested', { exact: true }).waitFor();
  checks.push('A denied spike was re-verified and approved, with all three steps in the audit log');

  await user.goto(base + '/app/alerts');
  await user.getByText('Unusual traffic surge', { exact: true }).first().waitFor();
  checks.push('The assigned User received the incident alert');

  const mobile = await newPage(390);
  for (const route of ['/', '/login', '/register']) await assertFits(mobile, route);
  await admin.setViewportSize({ width: 390, height: 900 });
  for (const route of ['/app', '/app/users', '/app/incidents', '/app/ai', '/app/approvals', '/app/demo', '/app/audit', '/app/settings']) {
    await assertFits(admin, route);
  }
  checks.push('Eleven public and administrator views fit a 390px viewport');
  assert.deepEqual(externalRequests, [], 'Offline build attempted an external request');
  assert.deepEqual(pageErrors, [], 'The browser reported an uncaught error');
  checks.push('No external requests or uncaught browser errors');
  const result = { status: 'PASS', checks, testEmail: email };
  await fs.writeFile(path.join(releaseDirectory, 'docs', 'mentor-verification.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ status: result.status, checks }, null, 2));
} finally {
  await browser.close();
}
