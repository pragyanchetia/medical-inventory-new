import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Navbar from "@/components/navbar";
import { componentType } from "../../../backend/src/shared/types";

const mockAuthState = {
  user: { userId: "u1", loginId: "admin_01", name: "Dr. Roy", role: "admin", isActive: true },
  shop: {
    shopId: "s1",
    shop_name: "City Pharmacy",
    owner_name: "Dr. Roy",
    gstin: "27ABCDE1234F1Z5",
    dl_no: "DL-99",
    address: "Main St",
    primary_phone: "9876543210",
  },
  isAdmin: true,
  logout: vi.fn(),
};

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => mockAuthState,
}));

describe("Navbar component", () => {
  it("renders Employers tab for Admin and fires handleComponentChange on click", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    mockAuthState.isAdmin = true;

    render(
      <Navbar
        formComponent={componentType.invoiceForm}
        handleComponentChange={onChange}
      />
    );

    expect(screen.getByText("City Pharmacy")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Employers" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tables" }));
    expect(onChange).toHaveBeenCalledWith(componentType.tables);
  });

  it("hides Employers tab for Employer role", () => {
    mockAuthState.isAdmin = false;

    render(
      <Navbar
        formComponent={componentType.memoForm}
        handleComponentChange={vi.fn()}
      />
    );

    expect(screen.getByText("Employer")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Employers" })
    ).not.toBeInTheDocument();
  });
});
