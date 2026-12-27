import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('signed out, /dashboard goes to the login page and back after signing in', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdashboard$/);
  await page.getByLabel('Username').fill('student1');
  await page.getByLabel('Password').fill('pass1234');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'My loans', level: 1 })).toBeVisible();
});

test('a student is sent from /staff to /forbidden', async ({ page }) => {
  await login(page, 'student1');
  await page.goto('/staff');
  await expect(page).toHaveURL(/\/forbidden$/);
  await expect(page.getByRole('heading', { name: 'This page is for lab staff only' })).toBeVisible();
});

test('wrong password shows its own message', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Username').fill('student1');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('form').getByRole('alert')).toHaveText('Wrong username or password.');
  await expect(page).toHaveURL(/\/login$/);
});

test('staff1 lands on the staff desk and can see every loan', async ({ page }) => {
  await login(page, 'staff1', /\/staff$/);
  await expect(page.getByRole('heading', { name: 'Staff desk' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm' }).first()).toBeVisible();
});
