"use client";

import React, { useCallback, useEffect, useState } from "react";
import { server } from "@/utils/server";
import { VendorMasterType } from "../../../../backend/src/shared/types";
import VendorFilter from "../filters/vendor-filter";
import useLoading from "@/hooks/loader.hook";
import { TablePagination } from "@mui/material";

const VendorDataTable = () => {
  const isLoading = useLoading();
  const header = [
    "SlNo.",
    "Id",
    "Wholesaler",
    "Address",
    "Phone",
    "Email",
    "DL No",
    "GSTIN",
    "Order Ids",
  ];

  const [vendors, setVendors] = useState<VendorMasterType[]>([]);
  const [filteredData, setFilteredData] = useState<VendorMasterType[]>([]);

  const handleFilterData = useCallback((next: VendorMasterType[]) => {
    setFilteredData([...next]);
    setPage(0);
  }, []);

  useEffect(() => {
    const getLogs = async () => {
      try {
        const response = await server.get(`/vendorRoute/get-vendor`);
        setVendors(response.data);
      } catch (error) {
        console.log("Error fetching vendors:", error);
      }
    };
    getLogs();
  }, [isLoading]);

  useEffect(() => {
    setFilteredData(vendors);
  }, [vendors]);

  const [page, setPage] = useState<number>(0);
  const [rowsPerPage, setRowsPerPage] = useState<number>(8);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-[#193b4f]">Filter</h2>
        <VendorFilter vendors={vendors} handleFilterData={handleFilterData} />
      </div>

      <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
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
                  .map((ven, key) => (
                    <tr
                      key={ven.vendorMasterId || key}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-2.5 px-3">
                        {page * rowsPerPage + key + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {ven.vendorMasterId}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#193b4f]">
                        {ven.vendor_name}
                      </td>
                      <td className="py-2.5 px-3">{ven.address}</td>
                      <td className="py-2.5 px-3">{ven.phone_no}</td>
                      <td className="py-2.5 px-3">{ven.email || "—"}</td>
                      <td className="py-2.5 px-3 font-mono">{ven.dl_no}</td>
                      <td className="py-2.5 px-3 font-mono">{ven.gstin}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1">
                          {ven.vendor_invoices?.map((inv, idx) => (
                            <span
                              key={idx}
                              className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[11px]"
                            >
                              {inv.invoice_No}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
              ) : (
                <tr>
                  <td
                    colSpan={header.length}
                    className="py-8 text-center text-slate-500"
                  >
                    No Vendor Found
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

export default VendorDataTable;
