import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import VendorForm from "@/components/forms/vendor-form";
import { server } from "@/utils/server";

vi.mock("@/utils/server", () => ({
  server: {
    post: vi.fn(),
  },
}));

describe("VendorForm component", () => {
  it("displays validation errors for empty fields and invalid phone", async () => {
    const user = userEvent.setup();
    render(<VendorForm />);

    await user.click(screen.getByRole("button", { name: "Add Vendor" }));
    await waitFor(() =>
      expect(screen.getAllByText("This field is Required!").length).toBeGreaterThan(0)
    );

    await user.type(screen.getByPlaceholderText("Enter 10-digit Phone Number"), "123");
    await user.click(screen.getByRole("button", { name: "Add Vendor" }));
    await waitFor(() =>
      expect(
        screen.getByText("Enter a valid 10-15 digit phone number!")
      ).toBeInTheDocument()
    );
    expect(server.post).not.toHaveBeenCalled();
  });

  it("submits valid vendor data, shows success banner, and resets inputs", async () => {
    const user = userEvent.setup();
    vi.mocked(server.post).mockResolvedValueOnce({
      status: 201,
      data: { message: "Vendor Added Successfully!" },
    } as any);

    render(<VendorForm />);

    await user.type(screen.getByPlaceholderText("Enter wholesaler Id"), "VND-10");
    await user.type(screen.getByPlaceholderText("Enter wholesaler Name"), "MediCorp");
    await user.type(screen.getByPlaceholderText("Enter wholesaler Address"), "Pune");
    await user.type(screen.getByPlaceholderText("Enter 10-digit Phone Number"), "9876543210");
    await user.type(screen.getByPlaceholderText("Enter wholesaler D.L. No."), "DL-555");
    await user.type(screen.getByPlaceholderText("Enter wholesaler GSTIN"), "27MEDIC1234F1Z5");

    await user.click(screen.getByRole("button", { name: "Add Vendor" }));

    await waitFor(() =>
      expect(screen.getByText("Vendor Added Successfully!")).toBeInTheDocument()
    );
    expect(server.post).toHaveBeenCalledWith(
      "/vendorRoute/add-vendor",
      expect.objectContaining({
        vendorMasterId: "VND-10",
        vendor_name: "MediCorp",
      })
    );
    expect(screen.getByPlaceholderText("Enter wholesaler Id")).toHaveValue("");
  });

  it("displays API error banner on failed submission", async () => {
    const user = userEvent.setup();
    vi.mocked(server.post).mockRejectedValueOnce({
      response: { data: { message: "Vendor with this GSTIN already exists!" } },
    });

    render(<VendorForm />);

    await user.type(screen.getByPlaceholderText("Enter wholesaler Id"), "VND-10");
    await user.type(screen.getByPlaceholderText("Enter wholesaler Name"), "MediCorp");
    await user.type(screen.getByPlaceholderText("Enter wholesaler Address"), "Pune");
    await user.type(screen.getByPlaceholderText("Enter 10-digit Phone Number"), "9876543210");
    await user.type(screen.getByPlaceholderText("Enter wholesaler D.L. No."), "DL-555");
    await user.type(screen.getByPlaceholderText("Enter wholesaler GSTIN"), "27MEDIC1234F1Z5");

    await user.click(screen.getByRole("button", { name: "Add Vendor" }));

    await waitFor(() =>
      expect(
        screen.getByText("Vendor with this GSTIN already exists!")
      ).toBeInTheDocument()
    );
  });
});
