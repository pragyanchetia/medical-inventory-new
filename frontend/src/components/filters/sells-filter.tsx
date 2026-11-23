"use client";

import React, { useEffect, useState } from "react";
import { Input } from "../ui/input";
import { MemoPricesType } from "../../../../backend/src/shared/types";

export type searchTypes = {
  memoNo: string;
  medicineName: string;
  batchNo: string;
  buyerName: string;
  expiry: string;
  sellingDate: string;
};

interface searchProps {
  logs: MemoPricesType[];
  handleFilterData: (filteredData: MemoPricesType[]) => void;
}

const SellsFilter = ({ logs, handleFilterData }: searchProps) => {
  const [searchParams, setSearchParams] = useState<searchTypes>({
    memoNo: "",
    medicineName: "",
    batchNo: "",
    buyerName: "",
    expiry: "",
    sellingDate: "",
  });

  useEffect(() => {
    const filtered = logs.filter((lg) => {
      const matchMemo =
        !searchParams.memoNo ||
        lg.memoPriceToMaster?.memoNo
          ?.toLowerCase()
          .includes(searchParams.memoNo.toLowerCase());
      const matchBatch =
        !searchParams.batchNo ||
        lg.batchNo?.toLowerCase().includes(searchParams.batchNo.toLowerCase());
      const matchMed =
        !searchParams.medicineName ||
        lg.medicine_name
          ?.toLowerCase()
          .includes(searchParams.medicineName.toLowerCase());
      const matchPatient =
        !searchParams.buyerName ||
        lg.memoPriceToMaster?.patient_name
          ?.toLowerCase()
          .includes(searchParams.buyerName.toLowerCase()) ||
        lg.memoPriceToMaster?.buyer_name
          ?.toLowerCase()
          .includes(searchParams.buyerName.toLowerCase());
      const matchExp =
        !searchParams.expiry || lg.expiry?.includes(searchParams.expiry);
      const matchDate =
        !searchParams.sellingDate ||
        lg.memoPriceToMaster?.memoDate?.includes(searchParams.sellingDate);

      return (
        matchMemo &&
        matchBatch &&
        matchMed &&
        matchPatient &&
        matchExp &&
        matchDate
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
      name: "memoNo",
      type: "text",
      ph: "Memo no...",
      label: "Memo No",
      value: searchParams.memoNo,
    },
    {
      name: "medicineName",
      type: "text",
      ph: "Medicine...",
      label: "Medicine Name",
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
      name: "buyerName",
      type: "text",
      ph: "Patient name...",
      label: "Patient Name",
      value: searchParams.buyerName,
    },
    {
      name: "sellingDate",
      type: "date",
      ph: "Sale date",
      label: "Selling Date",
      value: searchParams.sellingDate,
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

export default SellsFilter;
