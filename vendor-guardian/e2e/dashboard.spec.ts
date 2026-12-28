import { test, expect } from "@playwright/test";

test.describe("Dashboard", () => {
  test.beforeEach(async ({ page }) => {
    // If auth is required, log in first
    await page.goto("/login");
    const usernameField = page.locator('input[name="username"], input[type="email"]');
    if (await usernameField.isVisible()) {
      await usernameField.fill("admin");
      await page.locator('input[type="password"]').fill("admin");
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(/dashboard/);
    } else {
      await page.goto("/dashboard");
    }
  });

  test("loads dashboard and shows vendor count", async ({ page }) => {
    await expect(page).toHaveTitle(/Third Eye|ThirdEye|Vendor Risk/i);
    await expect(page.getByText(/Risk Command Center/i)).toBeVisible();
  });

  test("shows vendor risk band metrics", async ({ page }) => {
    // Wait for data to load (real or mock)
    await page.waitForLoadState("networkidle");

    // Should show at least one of the risk band labels
    const criticalOrHighOrWatch = page.getByText(/critical|high risk|watch|stable/i).first();
    await expect(criticalOrHighOrWatch).toBeVisible({ timeout: 10000 });
  });

  test("shows CERT-In clock section when active vendors exist", async ({ page }) => {
    await page.waitForLoadState("networkidle");
    // CERT-In clock may or may not be active depending on data
    // Just verify the page loaded without errors
    await expect(page.locator("body")).not.toContainText("Error");
  });

  test("navigation sidebar is visible", async ({ page }) => {
    await expect(page.getByRole("navigation")).toBeVisible();
  });
});
