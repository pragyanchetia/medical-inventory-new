import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MedicineForm from "@/components/forms/medicine-form";
import { server } from "@/utils/server";

vi.mock("@/utils/server", () => ({
  server: {
    post: vi.fn(),
  },
}));

describe("MedicineForm component", () => {
  it("validates past expiry date and required fields", async () => {
    const user = userEvent.setup();
    render(<MedicineForm />);

    fireEvent.change(screen.getByPlaceholderText("Enter medicine name"), { target: { value: "Dolo 650" } });
    fireEvent.change(screen.getByPlaceholderText("Enter pack"), { target: { value: "15 Tabs" } });
    fireEvent.change(screen.getByPlaceholderText("Enter mfg"), { target: { value: "Micro Labs" } });
    fireEvent.change(screen.getByPlaceholderText("Enter batch no"), { target: { value: "DL-01" } });
    fireEvent.change(screen.getByPlaceholderText("Enter quantity"), { target: { value: "20" } });
    fireEvent.change(screen.getByPlaceholderText("Enter location"), { target: { value: "A1" } });
    fireEvent.change(screen.getByPlaceholderText("Enter mrp"), { target: { value: "30" } });
    fireEvent.change(screen.getByPlaceholderText("Enter rate"), { target: { value: "22" } });
    fireEvent.change(screen.getByPlaceholderText("Enter gst"), { target: { value: "12" } });
    fireEvent.change(screen.getByPlaceholderText("Enter discount"), { target: { value: "5" } });

    const expiryInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(expiryInput, { target: { value: "2020-01-01" } });

    await user.click(screen.getByRole("button", { name: "Add Medicine" }));

    await waitFor(() =>
      expect(
        screen.getByText("Expiry Date must be in the future!")
      ).toBeInTheDocument()
    );
    expect(server.post).not.toHaveBeenCalled();
  });

  it("submits valid medicine batch and resets form", async () => {
    const user = userEvent.setup();
    vi.mocked(server.post).mockResolvedValueOnce({
      status: 201,
      data: { message: "New Medicine Batch Added Successfully!" },
    } as any);

    render(<MedicineForm />);

    fireEvent.change(screen.getByPlaceholderText("Enter medicine name"), { target: { value: "Dolo 650" } });
    fireEvent.change(screen.getByPlaceholderText("Enter pack"), { target: { value: "15 Tabs" } });
    fireEvent.change(screen.getByPlaceholderText("Enter mfg"), { target: { value: "Micro Labs" } });
    fireEvent.change(screen.getByPlaceholderText("Enter batch no"), { target: { value: "DL-01" } });
    fireEvent.change(screen.getByPlaceholderText("Enter quantity"), { target: { value: "20" } });
    fireEvent.change(screen.getByPlaceholderText("Enter location"), { target: { value: "A1" } });
    fireEvent.change(screen.getByPlaceholderText("Enter mrp"), { target: { value: "30" } });
    fireEvent.change(screen.getByPlaceholderText("Enter rate"), { target: { value: "22" } });
    fireEvent.change(screen.getByPlaceholderText("Enter gst"), { target: { value: "12" } });
    fireEvent.change(screen.getByPlaceholderText("Enter discount"), { target: { value: "5" } });

    const expiryInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(expiryInput, { target: { value: "2029-12-31" } });

    await user.click(screen.getByRole("button", { name: "Add Medicine" }));

    await waitFor(() =>
      expect(
        screen.getByText("New Medicine Batch Added Successfully!")
      ).toBeInTheDocument()
    );
    expect(server.post).toHaveBeenCalledWith(
      "/tableRoute/add-new-med",
      expect.objectContaining({
        medicine_name: "Dolo 650",
        batchNo: "DL-01",
        quantity: 20,
      })
    );
    expect(screen.getByPlaceholderText("Enter medicine name")).toHaveValue("");
  });
});
