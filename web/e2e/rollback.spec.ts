import { expect, test } from '@playwright/test';
import { chooseItem, loanForm, loanRows, login } from './helpers';

test('a 409 rolls the optimistic loan back and shows the API message beside the form', async ({ page }) => {
  await login(page, 'student1');
  // Wait until the list has loaded (the skeleton is aria-busy), then count the loans.
  const region = page.getByRole('region', { name: 'Your requests' });
  await expect(region).toBeVisible();
  await expect(region.locator('[aria-busy="true"]')).toHaveCount(0);
  const before = await loanRows(page).count();

  // Hold the POST for a moment so the optimistic row can be seen before the API answers.
  await page.route('**/api/bookings', async (route) => {
    if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });

  // The seed lends out every Thermal Camera, so the API answers 409.
  await chooseItem(page, 'Thermal Camera');
  await page.getByLabel('Quantity').fill('1');
  await page.getByLabel(/Purpose/).fill('should be refused');
  await loanForm(page).getByRole('button', { name: 'Send request' }).click();

  await expect(loanRows(page).filter({ hasText: 'Saving…' })).toHaveCount(1);

  const alert = loanForm(page).getByRole('alert');
  await expect(alert).toHaveText('Not enough units left');
  await expect(loanRows(page).filter({ hasText: 'Saving…' })).toHaveCount(0);
  await expect(loanRows(page)).toHaveCount(before);
  // What the student typed is kept.
  await expect(page.getByLabel(/Purpose/)).toHaveValue('should be refused');
  await expect(page.getByLabel('Quantity')).toHaveValue('1');
});
