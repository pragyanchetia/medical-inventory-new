"use client";

import React, { useEffect, useState } from "react";
import { Input } from "../ui/input";
import { VendorMasterType } from "../../../../backend/src/shared/types";

export type searchTypes = {
  vendorId: string;
  vendorName: string;
  orderId: string;
};

interface searchProps {
  vendors: VendorMasterType[];
  handleFilterData: (filteredData: VendorMasterType[]) => void;
}

const VendorFilter = ({ vendors, handleFilterData }: searchProps) => {
  const [searchParams, setSearchParams] = useState<searchTypes>({
    vendorId: "",
    vendorName: "",
    orderId: "",
  });

  useEffect(() => {
    const filtered = vendors.filter((vendor) => {
      const matchId =
        !searchParams.vendorId ||
        vendor.vendorMasterId
          ?.toLowerCase()
          .includes(searchParams.vendorId.toLowerCase());
      const matchName =
        !searchParams.vendorName ||
        vendor.vendor_name
          ?.toLowerCase()
          .includes(searchParams.vendorName.toLowerCase());
      const matchOrder =
        !searchParams.orderId ||
        vendor.vendor_invoices?.some((inv) =>
          inv.invoice_No
            ?.toLowerCase()
            .includes(searchParams.orderId.toLowerCase())
        );
      return matchId && matchName && matchOrder;
    });
    handleFilterData(filtered);
  }, [vendors, searchParams, handleFilterData]);

  const handleSearchParams = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSearchParams((prev) => ({ ...prev, [name]: value }));
  };

  const filtersInput = [
    {
      name: "vendorId",
      label: "Wholesaler ID",
      type: "text",
      ph: "Search wholesaler ID...",
      value: searchParams.vendorId,
    },
    {
      name: "vendorName",
      label: "Wholesaler Name",
      type: "text",
      ph: "Search distributor name...",
      value: searchParams.vendorName,
    },
    {
      name: "orderId",
      label: "Invoice / Order No",
      type: "text",
      ph: "Search order invoice no...",
      value: searchParams.orderId,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
      {filtersInput.map((ip, key) => (
        <div key={key} className="space-y-1">
          <label className="text-[11px] font-semibold text-[#5E747D]">
            {ip.label}
          </label>
          <Input
            type={ip.type}
            placeholder={ip.ph}
            name={ip.name}
            value={ip.value}
            onChange={handleSearchParams}
            className="h-9 text-xs"
          />
        </div>
      ))}
    </div>
  );
};

export default VendorFilter;
