import { test, expect } from "@playwright/test";

test.describe("E2E 02: Vendor & Medicine Creation and Inventory Tables", () => {
  test("logs in as Admin, adds Vendor and Medicine batch, and verifies them in Tables", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.print = () => {};
    });

    await page.goto("/");

    // Admin login
    await page.getByRole("button", { name: /Admin/i }).click();
    await page.getByPlaceholder("Enter admId").fill("admin_e2e");
    await page.getByPlaceholder("Enter password").fill("AdminPass123");
    await page.getByRole("button", { name: "Log In" }).click();
    await expect(page.getByText("E2E Care Pharmacy")).toBeVisible();

    // 1. Add Vendor
    await page.getByRole("button", { name: "Add Vendor" }).click();
    await expect(page.getByText("Create Wholesaler")).toBeVisible();

    await page.getByPlaceholder("Enter wholesaler Id").fill("VND-E2E-1");
    await page.getByPlaceholder("Enter wholesaler Name").fill("Prime Pharma Supply");
    await page.getByPlaceholder("Enter wholesaler Address").fill("Pune Industrial Area");
    await page.getByPlaceholder("Enter 10-digit Phone Number").fill("9811223344");
    await page.getByPlaceholder("Enter wholesaler D.L. No.").fill("DL-VND-901");
    await page.getByPlaceholder("Enter wholesaler GSTIN").fill("27PRIME1234F1Z9");
    await page.getByRole("button", { name: "Add Vendor" }).nth(1).click();

    await expect(page.getByText("Vendor Added Successfully!")).toBeVisible();

    // 2. Add Medicine batch
    await page.getByRole("button", { name: "Add Medicine" }).click();
    await expect(page.getByText("Create Medicine")).toBeVisible();

    await page.getByPlaceholder("Enter medicine name").fill("Azithromycin 500");
    await page.getByPlaceholder("Enter pack").fill("5 Tabs");
    await page.getByPlaceholder("Enter mfg").fill("Cipla");
    await page.getByPlaceholder("Enter batch no").fill("AZI-E2E-01");
    await page.getByPlaceholder("Enter quantity").fill("30");
    await page.getByPlaceholder("Enter location").fill("Rack A2");
    await page.getByPlaceholder("Enter mrp").fill("120");
    await page.getByPlaceholder("Enter rate").fill("85");
    await page.getByPlaceholder("Enter gst").fill("12");
    await page.getByPlaceholder("Enter discount").fill("5");
    await page.locator('input[type="date"]').fill("2029-12-31");

    await page.getByRole("button", { name: "Add Medicine" }).nth(1).click();
    await expect(
      page.getByText("New Medicine Batch Added Successfully!")
    ).toBeVisible();

    // 3. Verify in Tables -> Medicines Inventory & Vendors
    await page.getByRole("button", { name: "Tables" }).click();
    await expect(page.getByText("Azithromycin 500")).toBeVisible();
    await expect(page.getByText("AZI-E2E-01")).toBeVisible();

    await page.getByRole("button", { name: "Vendors" }).click();
    await expect(page.getByText("Prime Pharma Supply")).toBeVisible();
    await expect(page.getByText("VND-E2E-1")).toBeVisible();
  });
});
