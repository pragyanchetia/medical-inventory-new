import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SelectTable from "@/components/select-table";
import { tableTypes } from "../../../backend/src/shared/types";

describe("SelectTable component", () => {
  it("renders all 5 table navigation buttons and calls handleTableChange", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <SelectTable
        table={tableTypes.medicineTable}
        handleTableChange={handleChange}
      />
    );

    const labels = [
      "Medicines Inventory",
      "Vendors",
      "Buys",
      "Sells",
      "Memos",
    ];
    for (const label of labels) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }

    await user.click(screen.getByRole("button", { name: "Vendors" }));
    expect(handleChange).toHaveBeenCalledWith(tableTypes.vendorTable);

    await user.click(screen.getByRole("button", { name: "Memos" }));
    expect(handleChange).toHaveBeenCalledWith(tableTypes.memos);
  });
});
