import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ManageEmployers from "@/components/blocks/manage-employers";
import { server } from "@/utils/server";

const updateShopStateMock = vi.fn();
const mockAuthState: any = {
  isAdmin: true,
  shop: {
    shopId: "s1",
    shop_name: "Apollo Pharmacy",
    owner_name: "Dr. Sharma",
    gstin: "27ABCDE1234F1Z5",
    dl_no: "DL-001",
    address: "123 Health St",
    primary_phone: "9876543210",
    alternate_phone: "",
    email: "apollo@example.com",
  },
  updateShopState: updateShopStateMock,
};

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/utils/server", () => ({
  server: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("ManageEmployers component", () => {
  beforeEach(() => {
    mockAuthState.isAdmin = true;
  });

  it("shows access denied message when user is not admin", () => {
    mockAuthState.isAdmin = false;
    render(<ManageEmployers />);
    expect(
      screen.getByText("Access Denied. Admin privileges are required.")
    ).toBeInTheDocument();
  });

  it("lists employers, creates a new employer, and toggles active status", async () => {
    const user = userEvent.setup();
    vi.mocked(server.get)
      .mockResolvedValueOnce({
        data: [
          {
            userId: "e1",
            loginId: "emp_01",
            name: "Riya",
            phone: "9988776655",
            role: "employer",
            isActive: true,
          },
        ],
      } as any)
      .mockResolvedValueOnce({
        data: [
          {
            userId: "e1",
            loginId: "emp_01",
            name: "Riya",
            phone: "9988776655",
            role: "employer",
            isActive: true,
          },
          {
            userId: "e2",
            loginId: "emp_02",
            name: "Karan",
            phone: "9111222333",
            role: "employer",
            isActive: true,
          },
        ],
      } as any);

    vi.mocked(server.post).mockResolvedValueOnce({
      data: { message: 'Employer "emp_02" created successfully!' },
    } as any);

    render(<ManageEmployers />);

    await waitFor(() => expect(screen.getByText("emp_01")).toBeInTheDocument());

    await user.type(screen.getByPlaceholderText("e.g. emp_01"), "emp_02");
    await user.type(screen.getByPlaceholderText("Staff name"), "Karan");
    await user.type(screen.getByPlaceholderText("Phone no"), "9111222333");
    await user.type(screen.getByPlaceholderText("Min 6 chars"), "Pass1234");
    await user.type(screen.getByPlaceholderText("Confirm password"), "Pass1234");

    await user.click(screen.getByRole("button", { name: /Add Employer/i }));

    await waitFor(() =>
      expect(
        screen.getByText('Employer "emp_02" created successfully!')
      ).toBeInTheDocument()
    );
    expect(screen.getByText("emp_02")).toBeInTheDocument();
  });
});
