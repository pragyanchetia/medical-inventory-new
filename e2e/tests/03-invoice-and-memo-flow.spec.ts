import { test, expect } from "@playwright/test";

test.describe("E2E 03: Purchase Invoice & Sales Memo Stock Reconciliation", () => {
  test("creates a Purchase Invoice (stock +1) and a Sales Memo (stock -1) and verifies Buys, Sells & Memos tables", async ({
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

    // 1. Create Purchase Invoice (default view)
    await page.getByRole("button", { name: "Invoice" }).click();
    await expect(page.getByText("Create Invoice")).toBeVisible();

    // Select Wholesaler from MUI Autocomplete
    await page.locator("#vendor-autocomplete").click();
    await page.getByRole("option", { name: "Prime Pharma Supply" }).click();

    await page.getByPlaceholder("Enter Invoice No").fill("INV-E2E-100");
    await page.locator('input[type="date"]').fill("2026-12-22");

    // Select Medicine from MUI Autocomplete
    await page.locator("#medicine-batch-selector").click();
    await page
      .getByRole("option", { name: /Azithromycin 500/i })
      .click();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Print Invoice" }).click();
    await expect(
      page.getByText("New Invoice Created Successfully!")
    ).toBeVisible();

    // 2. Create Sales Memo
    await page.getByRole("button", { name: "Memo" }).click();
    await page.getByPlaceholder("Enter Patient name").fill("Suman Das");
    await page.getByPlaceholder("Enter Doctor name").fill("Dr. Banerjee");
    await page.getByPlaceholder("Enter 10-digit Phone Number").fill("9830011223");
    await page.getByPlaceholder("Enter Diagnostics").fill("Viral Fever");
    await page.getByPlaceholder("Enter Address").fill("Kolkata");
    await page.getByPlaceholder("Enter Transaction Id").fill("UPI-E2E-777");

    await page.locator("#medicine-batch-selector").click();
    await page
      .getByRole("option", { name: /Azithromycin 500/i })
      .click();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: /Print Memo/i }).click();
    await expect(page.getByText("Memo Created Successfully!")).toBeVisible();

    // 3. Verify Tables: Buys, Sells, Memos
    await page.getByRole("button", { name: "Tables" }).click();

    await page.getByRole("button", { name: "Buys" }).click();
    await expect(page.getByText("INV-E2E-100")).toBeVisible();

    await page.getByRole("button", { name: "Sells" }).click();
    await expect(page.getByText("Azithromycin 500")).toBeVisible();

    await page.getByRole("button", { name: "Memos" }).click();
    await expect(page.getByText("Suman Das")).toBeVisible();
    await expect(page.getByText("Dr. Banerjee")).toBeVisible();
  });
});
