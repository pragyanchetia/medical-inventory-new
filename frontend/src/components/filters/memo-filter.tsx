"use client";

import React, { useEffect, useState } from "react";
import { Input } from "../ui/input";
import { MemoMasterType } from "../../../../backend/src/shared/types";

export type searchTypes = {
  memoNo: string;
  patient: string;
  doctor: string;
  date: string;
};

interface searchProps {
  memo: MemoMasterType[];
  handleFilterData: (filteredData: MemoMasterType[]) => void;
}

const MemoFilter = ({ memo, handleFilterData }: searchProps) => {
  const [searchParams, setSearchParams] = useState<searchTypes>({
    memoNo: "",
    patient: "",
    doctor: "",
    date: "",
  });

  useEffect(() => {
    const filtered = memo.filter((lg) => {
      const matchMemo =
        !searchParams.memoNo ||
        lg.memoNo?.toLowerCase().includes(searchParams.memoNo.toLowerCase());
      const matchPatient =
        !searchParams.patient ||
        lg.patient_name
          ?.toLowerCase()
          .includes(searchParams.patient.toLowerCase());
      const matchDoctor =
        !searchParams.doctor ||
        lg.doctor_name
          ?.toLowerCase()
          .includes(searchParams.doctor.toLowerCase());
      const matchDate =
        !searchParams.date ||
        lg.memoDate?.toLowerCase().includes(searchParams.date.toLowerCase());
      return matchMemo && matchPatient && matchDoctor && matchDate;
    });
    handleFilterData(filtered);
  }, [memo, searchParams, handleFilterData]);

  const handleSearchParams = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSearchParams((prev) => ({ ...prev, [name]: value }));
  };

  const filtersInput = [
    {
      name: "memoNo",
      type: "text",
      ph: "Search memo no...",
      label: "Memo No",
      value: searchParams.memoNo,
    },
    {
      name: "patient",
      type: "text",
      ph: "Search patient...",
      label: "Patient Name",
      value: searchParams.patient,
    },
    {
      name: "doctor",
      type: "text",
      ph: "Search doctor...",
      label: "Doctor Name",
      value: searchParams.doctor,
    },
    {
      name: "date",
      type: "date",
      ph: "Filter date",
      label: "Memo Date",
      value: searchParams.date,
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

export default MemoFilter;
