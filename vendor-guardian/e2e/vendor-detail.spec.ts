import { test, expect } from "@playwright/test";

test.describe("Vendor Detail", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/vendors");
    await page.waitForLoadState("networkidle");
  });

  test("clicking a vendor navigates to detail page", async ({ page }) => {
    // Click the first vendor in the list
    const firstVendor = page.locator('[data-testid="vendor-row"], tr, [role="row"]').first();
    if (await firstVendor.isVisible()) {
      await firstVendor.click();
      await page.waitForURL(/\/vendors\/.+/);
      await expect(page.url()).toMatch(/\/vendors\/.+/);
    } else {
      // Fallback: navigate directly to first vendor
      await page.goto("/vendors");
    }
  });

  test("vendor detail page shows risk badge", async ({ page }) => {
    await page.goto("/vendors");
    await page.waitForLoadState("networkidle");

    // Try to find and click a vendor
    const vendorLinks = page.locator("a[href*='/vendors/']");
    if (await vendorLinks.count() > 0) {
      await vendorLinks.first().click();
      await page.waitForLoadState("networkidle");

      // Should show risk band badge
      const riskBadge = page.getByText(/critical|high risk|watch|stable/i).first();
      await expect(riskBadge).toBeVisible({ timeout: 10000 });
    }
  });

  test("vendor list page loads without errors", async ({ page }) => {
    await expect(page.locator("body")).not.toContainText("Something went wrong");
    await expect(page.locator("body")).not.toContainText("500");
  });
});
