import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Login from "@/components/login";
import { server } from "@/utils/server";

const completeAuthMock = vi.fn();

vi.mock("@/utils/server", () => ({
  server: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => ({
    completeAuth: completeAuthMock,
  }),
}));

describe("Login component", () => {
  it("shows role selection and Register Admin banner when admin is not yet registered", async () => {
    vi.mocked(server.get).mockResolvedValueOnce({
      data: { adminRegistered: false, shop: null },
    } as any);

    render(<Login />);

    await waitFor(() =>
      expect(screen.getByText("Register First")).toBeInTheDocument()
    );
    expect(
      screen.getByRole("button", { name: "Register Admin" })
    ).toBeInTheDocument();
  });

  it("validates password mismatch and submits admin registration", async () => {
    const user = userEvent.setup();
    vi.mocked(server.get).mockResolvedValueOnce({
      data: { adminRegistered: false, shop: null },
    } as any);
    vi.mocked(server.post).mockResolvedValueOnce({
      data: {
        token: "admin-jwt",
        user: { userId: "u1", loginId: "admin_01", role: "admin", isActive: true },
        shop: { shopId: "s1", shop_name: "Care Meds" },
        message: "Admin and Shop registered successfully!",
      },
    } as any);

    render(<Login />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Register Admin" })).toBeInTheDocument()
    );
    await user.click(screen.getByRole("button", { name: "Register Admin" }));

    fireEvent.change(screen.getByPlaceholderText("Enter shop name"), { target: { value: "Care Meds" } });
    fireEvent.change(screen.getByPlaceholderText("Owner full name"), { target: { value: "Dr. Roy" } });
    fireEvent.change(screen.getByPlaceholderText("15-character GSTIN"), { target: { value: "27ABCDE1234F1Z5" } });
    fireEvent.change(screen.getByPlaceholderText("Enter D.L. No."), { target: { value: "DL-101" } });
    fireEvent.change(screen.getByPlaceholderText("Full shop address"), { target: { value: "12 Main Rd" } });
    fireEvent.change(screen.getByPlaceholderText("10-digit mobile number"), { target: { value: "9876543210" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. admin_01"), { target: { value: "admin_01" } });
    fireEvent.change(screen.getByPlaceholderText("Min 6 chars"), { target: { value: "Secret123" } });
    fireEvent.change(screen.getByPlaceholderText("Confirm password"), { target: { value: "Mismatch" } });

    await user.click(screen.getByRole("button", { name: /Register Admin/i }));
    expect(
      screen.getByText("Password and Confirm Password do not match.")
    ).toBeInTheDocument();
    expect(server.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText("Confirm password"), { target: { value: "Secret123" } });
    await user.click(screen.getByRole("button", { name: /Register Admin/i }));

    await waitFor(() => expect(completeAuthMock).toHaveBeenCalledTimes(1));
    expect(completeAuthMock).toHaveBeenCalledWith(
      "admin-jwt",
      expect.objectContaining({ loginId: "admin_01" }),
      expect.objectContaining({ shop_name: "Care Meds" })
    );
  });

  it("handles Admin login success and API error feedback", async () => {
    const user = userEvent.setup();
    vi.mocked(server.get).mockResolvedValueOnce({
      data: {
        adminRegistered: true,
        shop: { shopId: "s1", shop_name: "Apollo Meds", address: "Park St" },
      },
    } as any);

    render(<Login />);

    await waitFor(() =>
      expect(screen.getByText("Apollo Meds")).toBeInTheDocument()
    );

    await user.click(screen.getByRole("button", { name: /Admin/i }));
    fireEvent.change(screen.getByPlaceholderText("Enter admId"), { target: { value: "admin_01" } });
    fireEvent.change(screen.getByPlaceholderText("Enter password"), { target: { value: "wrong" } });

    vi.mocked(server.post).mockRejectedValueOnce({
      response: { data: { message: "Invalid Admin ID (admId) or password." } },
    });

    await user.click(screen.getByRole("button", { name: "Log In" }));
    await waitFor(() =>
      expect(
        screen.getByText("Invalid Admin ID (admId) or password.")
      ).toBeInTheDocument()
    );

    vi.mocked(server.post).mockResolvedValueOnce({
      data: {
        token: "tok-ok",
        user: { userId: "u1", loginId: "admin_01", role: "admin", isActive: true },
        shop: { shopId: "s1", shop_name: "Apollo Meds" },
      },
    } as any);

    await user.click(screen.getByRole("button", { name: "Log In" }));
    await waitFor(() => expect(completeAuthMock).toHaveBeenCalledTimes(1));
  });
});
