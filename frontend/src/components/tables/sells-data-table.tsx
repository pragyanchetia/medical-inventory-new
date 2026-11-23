"use client";

import React, { useCallback, useEffect, useState } from "react";
import { server } from "@/utils/server";
import TablePagination from "@mui/material/TablePagination";
import { MemoPricesType } from "../../../../backend/src/shared/types";
import SellsFilter from "../filters/sells-filter";
import useLoading from "@/hooks/loader.hook";
import ExportTable from "../export";

type mostSellingType = {
  name: string;
  quantity: number;
};

const SellsDataTable = () => {
  const isLoading = useLoading();
  const header = [
    "SlNo.",
    "Memo",
    "Particulars",
    "Batch No",
    "Expiry",
    "Qty",
    "Rate",
    "GST",
    "Disc",
    "Total",
    "Patient Name",
    "Date",
  ];

  const [sells, setSells] = useState<MemoPricesType[]>([]);
  const [filteredData, setFilteredData] = useState<MemoPricesType[]>([]);

  const handleFilterData = useCallback((next: MemoPricesType[]) => {
    setFilteredData([...next]);
    setPage(0);
  }, []);

  useEffect(() => {
    const getLogs = async () => {
      try {
        const response = await server.get(`/memoRoute/get-sells`);
        setSells(response.data);
      } catch (error) {
        console.log("Error fetching sells:", error);
      }
    };
    getLogs();
  }, [isLoading]);

  useEffect(() => {
    setFilteredData(sells);
  }, [sells]);

  const [page, setPage] = useState<number>(0);
  const [rowsPerPage, setRowsPerPage] = useState<number>(8);

  const totalStockSold = filteredData.reduce(
    (acc, cur) => acc + cur.quantity,
    0
  );
  const totalSellsAmount = filteredData.reduce(
    (acc, cur) => acc + cur.total_price,
    0
  );

  const mostSellingMap = new Map<string, number>();
  filteredData.forEach((med) => {
    mostSellingMap.set(
      med.medicine_name,
      (mostSellingMap.get(med.medicine_name) || 0) + med.quantity
    );
  });
  const mostSelling: mostSellingType[] = Array.from(mostSellingMap.entries())
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity);

  return (
    <div className="space-y-4">
      {/* Top Logistics & Filter Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#193b4f]">
              Search Medicine
            </h2>
            <ExportTable data={filteredData} tableType="sells" />
          </div>
          <SellsFilter logs={sells} handleFilterData={handleFilterData} />
        </div>

        <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-[#193b4f]">Logistics</h2>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-slate-100 border border-slate-200 rounded-md p-2.5">
              <p className="text-xs text-slate-600">Total Item Sold</p>
              <p className="text-xl font-bold text-[#193b4f]">
                {totalStockSold}
              </p>
            </div>
            <div className="bg-slate-100 border border-slate-200 rounded-md p-2.5">
              <p className="text-xs text-slate-600">Total Sells</p>
              <p className="text-xl font-bold text-[#193b4f]">
                ₹{totalSellsAmount.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-md p-2.5">
            <h3 className="text-xs font-bold text-[#193b4f] mb-1">
              Most Sellings
            </h3>
            <div className="max-h-20 overflow-y-auto divide-y divide-slate-200 text-xs">
              {mostSelling.length > 0 ? (
                mostSelling.slice(0, 5).map((item, idx) => (
                  <div key={idx} className="flex justify-between py-1">
                    <span className="truncate">
                      {idx + 1}. {item.name}
                    </span>
                    <span className="font-semibold ml-2 shrink-0">
                      {item.quantity}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-slate-500 py-1">None</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead>
              <tr className="bg-[#405D72] text-[#efefef] text-xs font-semibold">
                {header.map((head, key) => (
                  <th key={key} className="py-2.5 px-3 whitespace-nowrap">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={header.length}
                    className="py-8 text-center text-slate-500"
                  >
                    Loading...
                  </td>
                </tr>
              ) : filteredData.length > 0 ? (
                filteredData
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((sell, key) => (
                    <tr key={key} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        {page * rowsPerPage + key + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold">
                        {sell.memoPriceToMaster?.memoNo}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#193b4f]">
                        {sell.medicine_name}
                      </td>
                      <td className="py-2.5 px-3 font-mono">{sell.batchNo}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {sell.expiry?.split("-").reverse().join("-")}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        {sell.quantity}
                      </td>
                      <td className="py-2.5 px-3">₹{sell.rate}</td>
                      <td className="py-2.5 px-3">{sell.gst}%</td>
                      <td className="py-2.5 px-3">{sell.discount}%</td>
                      <td className="py-2.5 px-3 font-semibold">
                        ₹{sell.total_price}
                      </td>
                      <td className="py-2.5 px-3">
                        {sell.memoPriceToMaster?.patient_name ||
                          sell.memoPriceToMaster?.buyer_name ||
                          "—"}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {sell.memoPriceToMaster?.memoDate
                          ?.split("-")
                          .reverse()
                          .join("-")}
                      </td>
                    </tr>
                  ))
              ) : (
                <tr>
                  <td
                    colSpan={header.length}
                    className="py-8 text-center text-slate-500"
                  >
                    No Sells Found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          rowsPerPageOptions={[8, 15, 25]}
          component="div"
          count={filteredData.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(_e, newPage) => setPage(newPage)}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
        />
      </div>
    </div>
  );
};

export default SellsDataTable;
