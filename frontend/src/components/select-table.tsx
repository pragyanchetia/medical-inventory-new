import React from "react";
import { cn } from "@/lib/utils";
import { tableTypes } from "../../../backend/src/shared/types";

interface tableSetterProp {
  table: string | undefined;
  handleTableChange: (value: string) => void;
}

const SelectTable = ({ table, handleTableChange }: tableSetterProp) => {
  const tables = [
    { header: "Medicines Inventory", type: tableTypes.medicineTable },
    { header: "Vendors", type: tableTypes.vendorTable },
    { header: "Buys", type: tableTypes.purchaseTable },
    { header: "Sells", type: tableTypes.sellsTable },
    { header: "Memos", type: tableTypes.memos },
  ];

  return (
    <div className="p-3.5">
      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-2.5 px-1">
        Tables
      </h2>
      <div className="flex md:flex-col gap-1.5 overflow-x-auto">
        {tables.map((med) => {
          const active = table === med.type;
          return (
            <button
              key={med.type}
              type="button"
              onClick={() => handleTableChange(med.type)}
              className={cn(
                "px-3 py-2 rounded-md text-left text-xs font-medium whitespace-nowrap transition-colors",
                active
                  ? "bg-emerald-400 text-[#122936] font-bold shadow-sm"
                  : "bg-white/10 text-[#efefef] hover:bg-white/20"
              )}
            >
              {med.header}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default SelectTable;
