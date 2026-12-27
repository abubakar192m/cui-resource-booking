import path from 'node:path';
import { expect, test } from '@playwright/test';
import { chooseItem, loanForm, login } from './helpers';

// Evidence screenshots of the running app. Only with EVIDENCE=1:
//   EVIDENCE=1 npx playwright test screenshots
test.skip(!process.env.EVIDENCE, 'set EVIDENCE=1 to take the evidence screenshots');

const shot = (name: string) => ({ path: path.join(__dirname, '..', '..', 'evidence', 'screens', `${name}.png`), fullPage: true });

test('evidence screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto('/');
  await page.screenshot(shot('01-landing'));

  await page.goto('/resources?q=meter');
  await expect(page.getByText(/Showing 1–/).filter({ visible: true })).toHaveCount(1);
  await page.screenshot(shot('02-list-search'));

  await page.goto('/resources?q=oscilloscope');
  await page.getByRole('link', { name: 'Oscilloscope', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oscilloscope');
  await page.screenshot(shot('03-detail'));

  const missing = await page.goto('/resources/0123456789abcdef01234567');
  expect(missing?.status()).toBe(404);
  await page.screenshot(shot('04-not-found'));

  await page.goto('/login');
  await page.screenshot(shot('05-login'));

  await login(page, 'student');
  await expect(page.getByRole('region', { name: 'Your requests' }).getByRole('listitem').first()).toBeVisible();
  await page.screenshot(shot('06-dashboard'));

  await chooseItem(page, 'Thermal Camera');
  await page.getByLabel('Quantity').fill('1');
  await loanForm(page).getByRole('button', { name: 'Send request' }).click();
  await expect(loanForm(page).getByRole('alert')).toHaveText('Not enough units left');
  await page.screenshot(shot('07-409-message'));

  await loanForm(page).getByRole('button', { name: 'Join the waitlist for 1 unit' }).click();
  await expect(page.getByRole('region', { name: 'Waiting for' })).toBeVisible();
  await page.screenshot(shot('12-waitlist-joined'));

  await page.goto('/staff');
  await expect(page).toHaveURL(/\/forbidden$/);
  await page.screenshot(shot('08-forbidden-for-student'));

  await page.context().clearCookies();
  await login(page, 'staff1', /\/staff$/);
  await page.screenshot(shot('09-staff'));

  await page.goto('/staff/insights');
  await expect(page.getByTestId('overdue-row').first()).toBeVisible();
  await page.screenshot(shot('13-staff-insights'));

  await page.goto('/api/health');
  await expect(page.getByText('"healthy"')).toBeVisible();
  await page.screenshot(shot('10-health'));

  // Narrow phone width.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/resources');
  await page.screenshot(shot('11-list-360px'));
});

test('evidence screenshot: a live reminder reaches the student', async ({ browser }) => {
  const student = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const staff = await (await browser.newContext()).newPage();
  await login(student, 'student3');
  await expect(student.getByTestId('live-status')).toBeVisible();

  await login(staff, 'staff1', /\/staff$/);
  await staff.goto('/staff/insights');
  await staff.getByRole('button', { name: 'Remind Hamza Student' }).click();

  await expect(student.getByTestId('live-notice')).toBeVisible();
  await student.screenshot({ ...shot('14-live-reminder'), fullPage: false });
});
