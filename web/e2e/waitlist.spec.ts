import { expect, test } from '@playwright/test';
import { chooseItem, loanForm, loanRows, login } from './helpers';

// The Quadcopter Drone Kit has one unit. student1 takes it; student2 is refused, joins the
// waitlist, and is told live the moment student1 gives it back. The data ends as it started.
test('waitlist: refused, queued, told live when the unit comes back, then requested', async ({ browser }) => {
  const first = await (await browser.newContext()).newPage();
  const second = await (await browser.newContext()).newPage();
  const tag = `e2e waitlist ${Date.now()}`;

  await login(first, 'student1');
  await chooseItem(first, 'Quadcopter Drone Kit');
  await first.getByLabel(/Purpose/).fill(tag);
  await loanForm(first).getByRole('button', { name: 'Send request' }).click();
  const held = loanRows(first).filter({ hasText: tag });
  await expect(held).toContainText('Waiting for staff');

  await login(second, 'student2');
  await expect(second.getByTestId('live-status')).toBeVisible();
  await chooseItem(second, 'Quadcopter Drone Kit');
  await loanForm(second).getByRole('button', { name: 'Send request' }).click();
  await expect(loanForm(second).getByRole('alert')).toHaveText('Not enough units left');
  await loanForm(second).getByRole('button', { name: 'Join the waitlist for 1 unit' }).click();
  await expect(loanForm(second).getByText(/You are 1st in line for Quadcopter Drone Kit/)).toBeVisible();
  const waiting = second.getByRole('region', { name: 'Waiting for' });
  await expect(waiting.getByTestId('waitlist-row')).toContainText('1st in line');

  // student1 gives the unit back; student2's page was not reloaded.
  await held.getByRole('button', { name: 'Cancel request' }).click();
  await expect(held).toContainText('Cancelled');
  const notice = second.getByTestId('live-notice');
  await expect(notice).toContainText('Quadcopter Drone Kit is free again');
  await expect(waiting.getByTestId('waitlist-row')).toContainText('Your turn');

  await notice.getByRole('link', { name: 'Request it now' }).click();
  await expect(second).toHaveURL(/resource=/);
  await loanForm(second).getByRole('button', { name: 'Send request' }).click();
  const mine = loanRows(second).filter({ hasText: 'Quadcopter Drone Kit' }).first();
  await expect(mine).toContainText('Waiting for staff');
  // Getting the loan removes the place in line.
  await expect(second.getByRole('region', { name: 'Waiting for' })).toHaveCount(0);

  await mine.getByRole('button', { name: 'Cancel request' }).click();
  await expect(mine).toContainText('Cancelled');
});

test('insights: staff see the overdue loan and the student gets the reminder live', async ({ browser }) => {
  const staff = await (await browser.newContext()).newPage();
  const student = await (await browser.newContext()).newPage();

  await login(student, 'student3');
  await expect(student.getByTestId('live-status')).toBeVisible();
  const overdueRow = loanRows(student).filter({ hasText: 'Hot Air Rework Station' });
  await expect(overdueRow).toContainText('Overdue: please return');
  await expect(overdueRow.getByRole('link', { name: 'Add return date to calendar' })).toHaveAttribute(
    'href',
    /\/api\/bookings\/[a-f0-9]{24}\/calendar$/,
  );

  await login(staff, 'staff1', /\/staff$/);
  await staff.getByRole('link', { name: 'Insights' }).click();
  await expect(staff.getByRole('heading', { name: 'Insights', level: 1 })).toBeVisible();
  await expect(staff.getByRole('heading', { name: 'Requests per week' })).toBeVisible();
  const row = staff.getByTestId('overdue-row').filter({ hasText: 'Hot Air Rework Station' });
  await expect(row).toContainText('Hamza Student');
  await row.getByRole('button', { name: 'Remind Hamza Student' }).click();
  await expect(row.getByRole('button', { name: 'Remind Hamza Student' })).toHaveText('Reminder sent');

  await expect(student.getByTestId('live-notice')).toContainText(/Hot Air Rework Station is \d+ days? overdue/);
});
