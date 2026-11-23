"use client";

import React, { useEffect, useState } from "react";
import SelectTable from "../select-table";
import Loader from "../loader";
import MedicineDataTable from "../tables/medicine-data-table";
import VendorDataTable from "../tables/vendor-data-table";
import PurchaseDataTable from "../tables/purchase-data-table";
import SellsDataTable from "../tables/sells-data-table";
import Memos from "../tables/memo-data-table";
import { tableTypes } from "../../../../backend/src/shared/types";

const DataTables = () => {
  const [table, setTable] = useState<string>(tableTypes.medicineTable);

  const handleTableChange = (value: string) => {
    sessionStorage.setItem("navTableState", value);
    setTable(value);
  };

  useEffect(() => {
    const savedComponent = sessionStorage.getItem("navTableState");
    setTable(savedComponent || tableTypes.medicineTable);
  }, []);

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-3.5rem)]">
      <aside className="bg-[#405D72] md:w-52 shrink-0 border-t border-white/10">
        <SelectTable handleTableChange={handleTableChange} table={table} />
      </aside>
      <div className="flex-1 min-w-0 p-4 sm:p-5">
        {table === tableTypes.medicineTable ? (
          <MedicineDataTable />
        ) : table === tableTypes.vendorTable ? (
          <VendorDataTable />
        ) : table === tableTypes.purchaseTable ? (
          <PurchaseDataTable />
        ) : table === tableTypes.sellsTable ? (
          <SellsDataTable />
        ) : table === tableTypes.memos ? (
          <Memos />
        ) : (
          <Loader />
        )}
      </div>
    </div>
  );
};

export default DataTables;
