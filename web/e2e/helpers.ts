import { expect, type Page } from '@playwright/test';

export const PASSWORD = 'pass1234';

export async function login(page: Page, username: string, expectedPath = /\/dashboard$/) {
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(expectedPath);
}

// Picks an item in the loan form by (part of) its name.
export async function chooseItem(page: Page, name: string) {
  const value = await page.locator('option', { hasText: name }).first().getAttribute('value');
  if (!value) throw new Error(`no option for ${name}`);
  await page.getByLabel('Item').selectOption(value);
}

export const loanForm = (page: Page) => page.getByRole('form', { name: 'Request a loan' });
export const loanRows = (page: Page) => page.getByRole('region', { name: 'Your requests' }).getByRole('listitem');
