import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider, useAuth } from "@/hooks/auth-context";
import { server } from "@/utils/server";

vi.mock("@/utils/server", () => ({
  server: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const TestConsumer = () => {
  const { user, shop, isAdmin, isAuthenticated, isLoading, completeAuth, logout, updateShopState } =
    useAuth();

  if (isLoading) return <div>Loading Auth...</div>;

  return (
    <div>
      <span data-testid="authenticated">{String(isAuthenticated)}</span>
      <span data-testid="isAdmin">{String(isAdmin)}</span>
      <span data-testid="loginId">{user?.loginId || "none"}</span>
      <span data-testid="shopName">{shop?.shop_name || "none"}</span>
      <button
        onClick={() =>
          completeAuth(
            "tok-123",
            {
              userId: "u1",
              loginId: "admin_01",
              role: "admin",
              isActive: true,
            },
            {
              shopId: "s1",
              shop_name: "Care Pharmacy",
              owner_name: "Dr. Roy",
              gstin: "27ABCDE1234F1Z5",
              dl_no: "DL-1",
              address: "Main Rd",
              primary_phone: "9876543210",
            }
          )
        }
      >
        Complete Auth
      </button>
      <button
        onClick={() =>
          updateShopState({
            shopId: "s1",
            shop_name: "Care Pharmacy Plus",
            owner_name: "Dr. Roy",
            gstin: "27ABCDE1234F1Z5",
            dl_no: "DL-1",
            address: "Main Rd",
            primary_phone: "9876543210",
          })
        }
      >
        Update Shop
      </button>
      <button onClick={logout}>Logout</button>
    </div>
  );
};

describe("AuthProvider & useAuth", () => {
  it("throws when useAuth is called outside AuthProvider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<TestConsumer />)).toThrow(
      "useAuth must be used inside an AuthProvider"
    );
    spy.mockRestore();
  });

  it("starts unauthenticated when no token is in localStorage", async () => {
    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("authenticated")).toHaveTextContent("false")
    );
    expect(server.get).not.toHaveBeenCalled();
  });

  it("hydrates session via /userRoute/me when token exists", async () => {
    localStorage.setItem("token", "existing-jwt");
    vi.mocked(server.get).mockResolvedValueOnce({
      data: {
        user: { userId: "u2", loginId: "emp_01", role: "employer", isActive: true },
        shop: {
          shopId: "s1",
          shop_name: "City Meds",
          owner_name: "Owner",
          gstin: "27ABCDE1234F1Z5",
          dl_no: "DL-2",
          address: "Park St",
          primary_phone: "9876543210",
        },
      },
    } as any);

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("authenticated")).toHaveTextContent("true")
    );
    expect(screen.getByTestId("isAdmin")).toHaveTextContent("false");
    expect(screen.getByTestId("loginId")).toHaveTextContent("emp_01");
    expect(screen.getByTestId("shopName")).toHaveTextContent("City Meds");
    expect(document.title).toBe("City Meds — RMS");
  });

  it("handles completeAuth, updateShopState, and logout", async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("authenticated")).toHaveTextContent("false")
    );

    await user.click(screen.getByRole("button", { name: "Complete Auth" }));
    expect(screen.getByTestId("authenticated")).toHaveTextContent("true");
    expect(screen.getByTestId("isAdmin")).toHaveTextContent("true");
    expect(localStorage.getItem("token")).toBe("tok-123");

    await user.click(screen.getByRole("button", { name: "Update Shop" }));
    expect(screen.getByTestId("shopName")).toHaveTextContent("Care Pharmacy Plus");

    sessionStorage.setItem("navComponentState", "tables");
    await user.click(screen.getByRole("button", { name: "Logout" }));
    expect(screen.getByTestId("authenticated")).toHaveTextContent("false");
    expect(localStorage.getItem("token")).toBeNull();
    expect(sessionStorage.getItem("navComponentState")).toBeNull();
  });
});
