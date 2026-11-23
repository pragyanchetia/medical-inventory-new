"use client";

import React, { useEffect, useState } from "react";
import { Input } from "../ui/input";
import { InvoicePricesType } from "../../../../backend/src/shared/types";

export type searchTypes = {
  invoiceNo: string;
  medicineName: string;
  batchNo: string;
  vendorName: string;
  expiry: string;
  invoiceDate: string;
};

interface searchProps {
  logs: InvoicePricesType[];
  handleFilterData: (filteredData: InvoicePricesType[]) => void;
}

const PurchaseFilter = ({ logs, handleFilterData }: searchProps) => {
  const [searchParams, setSearchParams] = useState<searchTypes>({
    invoiceNo: "",
    medicineName: "",
    batchNo: "",
    vendorName: "",
    expiry: "",
    invoiceDate: "",
  });

  useEffect(() => {
    const filtered = logs.filter((lg) => {
      const matchInv =
        !searchParams.invoiceNo ||
        lg.invoicePriceToMaster?.invoice_No
          ?.toLowerCase()
          .includes(searchParams.invoiceNo.toLowerCase());
      const matchMed =
        !searchParams.medicineName ||
        lg.medicine_name
          ?.toLowerCase()
          .includes(searchParams.medicineName.toLowerCase());
      const matchBatch =
        !searchParams.batchNo ||
        lg.batchNo?.toLowerCase().includes(searchParams.batchNo.toLowerCase());
      const matchVen =
        !searchParams.vendorName ||
        lg.invoicePriceToMaster?.invoiceToVendor?.vendor_name
          ?.toLowerCase()
          .includes(searchParams.vendorName.toLowerCase());
      const matchExp =
        !searchParams.expiry || lg.expiry?.includes(searchParams.expiry);
      const matchDate =
        !searchParams.invoiceDate ||
        lg.invoicePriceToMaster?.invoice_date?.includes(
          searchParams.invoiceDate
        );
      return (
        matchInv && matchMed && matchBatch && matchVen && matchExp && matchDate
      );
    });
    handleFilterData(filtered);
  }, [logs, searchParams, handleFilterData]);

  const handleSearchParams = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSearchParams((prev) => ({ ...prev, [name]: value }));
  };

  const filtersInput = [
    {
      name: "invoiceNo",
      type: "text",
      ph: "Invoice no...",
      label: "Invoice No",
      value: searchParams.invoiceNo,
    },
    {
      name: "medicineName",
      type: "text",
      ph: "Medicine name...",
      label: "Medicine",
      value: searchParams.medicineName,
    },
    {
      name: "batchNo",
      type: "text",
      ph: "Batch no...",
      label: "Batch No",
      value: searchParams.batchNo,
    },
    {
      name: "vendorName",
      type: "text",
      ph: "Wholesaler...",
      label: "Wholesaler",
      value: searchParams.vendorName,
    },
    {
      name: "invoiceDate",
      type: "date",
      ph: "Invoice date",
      label: "Invoice Date",
      value: searchParams.invoiceDate,
    },
    {
      name: "expiry",
      type: "date",
      ph: "Expiry date",
      label: "Expiry Date",
      value: searchParams.expiry,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 w-full">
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

export default PurchaseFilter;
