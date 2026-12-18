import { test, expect } from "@playwright/test";

test.describe("E2E 01: Onboarding, Admin/Employer Auth & RBAC", () => {
  test("registers Shop & Admin, creates Employer, verifies login & RBAC", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.print = () => {};
    });

    await page.goto("/");

    // 1. Fresh DB shows Register First & Register Admin
    await expect(page.getByText("Register First")).toBeVisible();
    await page.getByRole("button", { name: "Register Admin" }).click();

    await page.getByPlaceholder("Enter shop name").fill("E2E Care Pharmacy");
    await page.getByPlaceholder("Owner full name").fill("Dr. E2E Owner");
    await page.getByPlaceholder("15-character GSTIN").fill("27E2EPH1234F1Z5");
    await page.getByPlaceholder("Enter D.L. No.").fill("DL-E2E-001");
    await page.getByPlaceholder("Full shop address").fill("99 Test Avenue, Mumbai");
    await page.getByPlaceholder("10-digit mobile number").fill("9876543210");
    await page.getByPlaceholder("e.g. admin_01").fill("admin_e2e");
    await page.getByPlaceholder("Min 6 chars").fill("AdminPass123");
    await page.getByPlaceholder("Confirm password").fill("AdminPass123");

    await page.getByRole("button", { name: /Register Admin/i }).click();

    // 2. Authenticated as Admin
    await expect(page.getByText("E2E Care Pharmacy")).toBeVisible();
    await expect(page.getByRole("button", { name: "Employers" })).toBeVisible();

    // 3. Navigate to Employers tab and create an Employer account
    await page.getByRole("button", { name: "Employers" }).click();
    await expect(page.getByText("Employers & Shop Details")).toBeVisible();

    await page.getByPlaceholder("e.g. emp_01").fill("emp_e2e");
    await page.getByPlaceholder("Staff name").fill("Riya Staff");
    await page.getByPlaceholder("Phone no").fill("9988776655");
    await page.getByPlaceholder("Min 6 chars").fill("EmpPass123");
    await page.getByPlaceholder("Confirm password").fill("EmpPass123");
    await page.getByRole("button", { name: /Add Employer/i }).click();

    await expect(page.getByRole("cell", { name: "emp_e2e" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Riya Staff" })).toBeVisible();

    // 4. Sign out via user dropdown
    await page.locator("header button").last().click();
    await page.getByText("Sign Out").click();
    await expect(page.getByText("Login — Select User Role")).toBeVisible();

    // 5. Log in as Employer and verify Employers tab is hidden (RBAC)
    await page.getByRole("button", { name: /Employer/i }).click();
    await page.getByPlaceholder("Enter empId").fill("emp_e2e");
    await page.getByPlaceholder("Enter password").fill("EmpPass123");
    await page.getByRole("button", { name: "Log In" }).click();

    await expect(page.getByText("E2E Care Pharmacy")).toBeVisible();
    await expect(page.getByRole("button", { name: "Tables" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Employers" })
    ).not.toBeVisible();
  });
});
