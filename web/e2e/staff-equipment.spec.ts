import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('staff add, edit and remove an item; an item on loan cannot be removed', async ({ page }) => {
  const name = `E2E Probe ${Date.now()}`;
  await login(page, 'staff1', /\/staff$/);
  await page.getByRole('link', { name: 'Manage equipment' }).click();
  await expect(page.getByRole('heading', { name: 'Manage equipment' })).toBeVisible();

  const add = page.getByRole('form', { name: 'Add an item' });
  await add.getByLabel('Name').fill(name);
  await add.getByLabel('Category').fill('Measurement');
  await add.getByLabel('Total units').fill('2');
  await add.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByText(`Added ${name}.`)).toBeVisible();

  const row = page.getByRole('listitem', { name });
  await expect(row).toContainText('2 of 2 free');
  await row.getByRole('button', { name: 'Edit' }).click();
  await row.getByLabel('Total units').fill('5');
  await row.getByLabel('Location (optional)').fill('Lab 7');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(row).toContainText('Lab 7 · 5 of 5 free');

  // Students see the new item in the public list.
  const visitor = await (await page.context().browser()!.newContext()).newPage();
  await visitor.goto(`/resources?q=${encodeURIComponent(name)}`);
  await expect(visitor.getByRole('link', { name })).toBeVisible();

  await row.getByRole('button', { name: 'Remove' }).click();
  await row.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.getByText(`Removed ${name}.`)).toBeVisible();
  await expect(page.getByRole('listitem', { name })).toHaveCount(0);

  // The Thermal Camera's only unit is on a confirmed loan (seed).
  const camera = page.getByRole('listitem', { name: 'Thermal Camera' });
  await camera.getByRole('button', { name: 'Remove' }).click();
  await camera.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(camera.getByRole('alert')).toContainText('still pending or confirmed');
});
