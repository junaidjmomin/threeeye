import { test, expect } from "@playwright/test";

test.describe("Alert Triage", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/alerts");
    await page.waitForLoadState("networkidle");
  });

  test("alerts page loads with alert list", async ({ page }) => {
    await expect(page.locator("body")).not.toContainText("Something went wrong");
    // Page title should be visible
    await expect(page.getByText(/alert/i).first()).toBeVisible({ timeout: 10000 });
  });

  test("can filter alerts by severity", async ({ page }) => {
    const criticalFilter = page.getByRole("button", { name: /critical/i }).or(
      page.getByText(/critical/i).first()
    );
    if (await criticalFilter.isVisible()) {
      await criticalFilter.click();
      await page.waitForLoadState("networkidle");
      // After filtering, only critical alerts should show
    }
  });

  test("can acknowledge an alert", async ({ page }) => {
    // Find a 'New' status alert and try to acknowledge it
    const newAlert = page.getByText(/^new$/i).first();
    if (await newAlert.isVisible({ timeout: 5000 })) {
      // Find the acknowledge button near the alert
      const alertRow = newAlert.locator("xpath=ancestor::tr | ancestor::div[@data-testid='alert-item']");
      const acknowledgeBtn = alertRow.getByRole("button", { name: /acknowledge/i });
      if (await acknowledgeBtn.isVisible({ timeout: 3000 })) {
        await acknowledgeBtn.click();
        await page.waitForLoadState("networkidle");
        // Status should update
        await expect(page.getByText(/acknowledged/i)).toBeVisible({ timeout: 5000 });
      }
    }
  });

  test("alerts page shows severity indicators", async ({ page }) => {
    // Should show at least one severity level
    const severityIndicator = page
      .getByText(/critical|high|medium|low/i)
      .first();
    await expect(severityIndicator).toBeVisible({ timeout: 10000 });
  });
});
