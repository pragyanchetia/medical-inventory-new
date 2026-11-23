"use client";

import React, { useCallback, useEffect, useState } from "react";
import { server } from "@/utils/server";
import { InvoicePricesType } from "../../../../backend/src/shared/types";
import PurchaseFilter from "../filters/purchase-filter";
import useLoading from "@/hooks/loader.hook";
import { TablePagination } from "@mui/material";
import ExportTable from "../export";

const PurchaseDataTable = () => {
  const isLoading = useLoading();
  const header = [
    "SlNo.",
    "Particular",
    "Batch No",
    "Qty",
    "MRP",
    "Rate",
    "Disc",
    "GST",
    "Total",
    "Expiry",
    "Invoice Id",
    "Invoice Date",
    "Vendor",
  ];

  const [purchases, setPurchases] = useState<InvoicePricesType[]>([]);
  const [filteredData, setFilteredData] = useState<InvoicePricesType[]>([]);

  useEffect(() => {
    const getLogs = async () => {
      try {
        const response = await server.get(`/invoiceRoute/get-purchases`);
        setPurchases(response.data);
      } catch (error) {
        console.log("Error fetching purchase details:", error);
      }
    };
    getLogs();
  }, [isLoading]);

  useEffect(() => {
    setFilteredData(purchases);
  }, [purchases]);

  const handleFilterData = useCallback((next: InvoicePricesType[]) => {
    setFilteredData([...next]);
    setPage(0);
  }, []);

  const totalPurchaseQuantity = filteredData.reduce(
    (acc, cur) => acc + cur.quantity,
    0
  );
  const totalPurchaseAmount = filteredData.reduce(
    (acc, cur) => acc + cur.total_med_amount,
    0
  );

  const [page, setPage] = useState<number>(0);
  const [rowsPerPage, setRowsPerPage] = useState<number>(8);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#193b4f]">
              Search Medicine
            </h2>
            <ExportTable data={filteredData} tableType="purchase" />
          </div>
          <PurchaseFilter
            logs={purchases}
            handleFilterData={handleFilterData}
          />
        </div>

        <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-[#193b4f]">Logistics</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            <div className="bg-slate-100 border border-slate-200 rounded-md p-3">
              <p className="text-xs text-slate-600">Total Purchase Quantity</p>
              <p className="text-2xl font-bold text-[#193b4f]">
                {totalPurchaseQuantity}
              </p>
            </div>
            <div className="bg-slate-100 border border-slate-200 rounded-md p-3">
              <p className="text-xs text-slate-600">Total Purchase Amount</p>
              <p className="text-2xl font-bold text-[#193b4f]">
                ₹{Math.round(totalPurchaseAmount)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px]">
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
                  .map((purchase, key) => (
                    <tr key={key} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        {page * rowsPerPage + key + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#193b4f]">
                        {purchase.medicine_name}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {purchase.batchNo}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        {purchase.quantity}
                      </td>
                      <td className="py-2.5 px-3">₹{purchase.mrp}</td>
                      <td className="py-2.5 px-3">₹{purchase.rate}</td>
                      <td className="py-2.5 px-3">{purchase.discount}%</td>
                      <td className="py-2.5 px-3">{purchase.gst}%</td>
                      <td className="py-2.5 px-3 font-semibold">
                        ₹{purchase.total_med_amount}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {purchase.expiry?.split("-").reverse().join("-")}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold">
                        {purchase.invoicePriceToMaster?.invoice_No}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {purchase.invoicePriceToMaster?.invoice_date
                          ?.split("-")
                          .reverse()
                          .join("-")}
                      </td>
                      <td className="py-2.5 px-3 font-medium">
                        {
                          purchase.invoicePriceToMaster?.invoiceToVendor
                            ?.vendor_name
                        }
                      </td>
                    </tr>
                  ))
              ) : (
                <tr>
                  <td
                    colSpan={header.length}
                    className="py-8 text-center text-slate-500"
                  >
                    No Purchase Found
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

export default PurchaseDataTable;
