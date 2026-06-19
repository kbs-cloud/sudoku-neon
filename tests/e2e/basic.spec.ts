import { test, expect } from '@playwright/test';

test('should load the home page and verify elements', async ({ page }) => {
  await page.goto('/');
  // Basic assertions
  await expect(page).toHaveTitle(/.*Sudoku Neon|.*Decryption Matrix/i);
});
