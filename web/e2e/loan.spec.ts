import { expect, test } from '@playwright/test';
import { chooseItem, loanForm, loanRows, login } from './helpers';

test('student1 requests a loan, sees it saved after a reload, then cancels it', async ({ page }) => {
  const purpose = `e2e loan ${Date.now()}`;
  await login(page, 'student1');

  await chooseItem(page, 'Laser Distance Meter');
  await page.getByLabel('Quantity').fill('1');
  await page.getByLabel(/Purpose/).fill(purpose);
  await loanForm(page).getByRole('button', { name: 'Send request' }).click();

  // Wait for the saved loan (status from the API), not the temporary "Saving…" row.
  const row = loanRows(page).filter({ hasText: purpose });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Waiting for staff');
  await expect(row).not.toHaveAttribute('aria-busy', 'true');

  await page.reload();
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Waiting for staff');

  // Leave the data as it was.
  await row.getByRole('button', { name: 'Cancel request' }).click();
  await expect(row).toContainText('Cancelled');
});
