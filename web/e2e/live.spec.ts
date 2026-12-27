import { expect, test } from '@playwright/test';
import { chooseItem, loanForm, loanRows, login } from './helpers';

// Three separate browsers: a signed-out visitor, a student and a staff member.
test('live: a visitor sees the stock drop and the student sees staff confirm, without reloading', async ({ browser }) => {
  const guest = await (await browser.newContext()).newPage();
  const student = await (await browser.newContext()).newPage();
  const staff = await (await browser.newContext()).newPage();
  const purpose = `e2e live ${Date.now()}`;

  await guest.goto('/resources?q=Vernier');
  await guest.getByRole('link', { name: 'Vernier Caliper Set' }).click();
  await expect(guest.getByText('20 of 20 available')).toBeVisible();
  await expect(guest.getByTestId('live-status')).toBeVisible();

  await login(student, 'student1');
  await expect(student.getByTestId('live-status')).toBeVisible();
  await chooseItem(student, 'Vernier Caliper Set');
  await student.getByLabel('Quantity').fill('2');
  await student.getByLabel(/Purpose/).fill(purpose);
  await loanForm(student).getByRole('button', { name: 'Send request' }).click();
  const row = loanRows(student).filter({ hasText: purpose });
  await expect(row).toContainText('Waiting for staff');

  // The visitor's page was rendered before the loan; only the socket can change it.
  await expect(guest.getByText('18 of 20 available')).toBeVisible();

  await login(staff, 'staff1', /\/staff$/);
  const staffRow = staff.getByRole('listitem').filter({ hasText: purpose });
  await staffRow.getByRole('button', { name: 'Confirm' }).click();

  // The student's list refetches on loan:updated; no reload here.
  await expect(row).toContainText('Confirmed');

  // Leave the data as it was.
  await row.getByRole('button', { name: 'Cancel request' }).click();
  await expect(row).toContainText('Cancelled');
  await expect(guest.getByText('20 of 20 available')).toBeVisible();
});
