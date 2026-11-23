"use client";

import React, { useEffect, useState } from "react";
import { Input } from "../ui/input";
import { MedicinesType } from "../../../../backend/src/shared/types";

export type searchTypes = {
  medicineName: string;
  batchNo: string;
  expiry: string;
  mfgBy: string;
};

interface searchProps {
  meds: MedicinesType[];
  handleFilterData: (filteredData: MedicinesType[]) => void;
}

const MedicineFilter = ({ meds, handleFilterData }: searchProps) => {
  const [searchParams, setSearchParams] = useState<searchTypes>({
    medicineName: "",
    batchNo: "",
    expiry: "",
    mfgBy: "",
  });

  useEffect(() => {
    const filtered = meds.filter((med) => {
      const matchName =
        !searchParams.medicineName ||
        med.batchToMedicine?.medicine_name
          ?.toLowerCase()
          .includes(searchParams.medicineName.toLowerCase());
      const matchBatch =
        !searchParams.batchNo ||
        med.batchNo?.toLowerCase().includes(searchParams.batchNo.toLowerCase());
      const matchExp =
        !searchParams.expiry || med.expiry?.includes(searchParams.expiry);
      const matchMfg =
        !searchParams.mfgBy ||
        med.batchToMedicine?.mfgBy
          ?.toLowerCase()
          .includes(searchParams.mfgBy.toLowerCase());
      return matchName && matchBatch && matchExp && matchMfg;
    });
    handleFilterData(filtered);
  }, [meds, searchParams, handleFilterData]);

  const handleSearchParams = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSearchParams((prev) => ({ ...prev, [name]: value }));
  };

  const filtersInput = [
    {
      name: "medicineName",
      label: "Medicine Name",
      type: "text",
      ph: "Search medicine...",
      value: searchParams.medicineName,
    },
    {
      name: "batchNo",
      label: "Batch No",
      type: "text",
      ph: "Search batch...",
      value: searchParams.batchNo,
    },
    {
      name: "mfgBy",
      label: "Manufacturer",
      type: "text",
      ph: "Search MFG...",
      value: searchParams.mfgBy,
    },
    {
      name: "expiry",
      label: "Expiry Date",
      type: "date",
      ph: "Filter expiry",
      value: searchParams.expiry,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 w-full">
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

export default MedicineFilter;
