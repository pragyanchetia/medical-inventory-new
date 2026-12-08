"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MedicinesType } from "../../../../backend/src/shared/types";
import { server } from "@/utils/server";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import MedicineFilter from "../filters/medicines-filter";
import useLoading from "@/hooks/loader.hook";
import { TablePagination } from "@mui/material";
import ExportTable from "../export";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/auth-context";

const MedicineDataTable = () => {
  const isLoading = useLoading();
  const { isAdmin } = useAuth();

  const header = [
    "SlNo.",
    "Particulars",
    "Batch No",
    "MFG By",
    "Pack",
    "HSN",
    "Qty",
    "Location",
    "MRP",
    "Rate",
    "Total Price",
    "Exp",
    ...(isAdmin ? ["Delete"] : []),
  ];

  const [medicines, setMedicines] = useState<MedicinesType[]>([]);
  const [filteredData, setFilteredData] = useState<MedicinesType[]>([]);

  const handleFilterData = useCallback((next: MedicinesType[]) => {
    setFilteredData([...next]);
    setPage(0);
  }, []);

  useEffect(() => {
    const getLogs = async () => {
      try {
        const response = await server.get(`/tableRoute/get-all-med`);
        setMedicines(response.data);
      } catch (error) {
        console.log("Error fetching medicines:", error);
      }
    };
    getLogs();
  }, [isLoading]);

  useEffect(() => {
    setFilteredData(medicines);
  }, [medicines]);

  const [removeDeleted, setRemovedDeleted] = useState<string[]>([]);
  const visibleData = filteredData.filter(
    (med) => !removeDeleted.includes(med.batchId)
  );

  const [updatedDeltas, setUpdatedDeltas] = useState<Record<string, number>>(
    {}
  );

  const totalStock = visibleData.reduce(
    (acc, cur) => acc + cur.quantity + (updatedDeltas[cur.batchId] || 0),
    0
  );
  const totalAmount = visibleData.reduce(
    (acc, cur) =>
      acc + cur.total_amount + (updatedDeltas[cur.batchId] || 0) * cur.rate,
    0
  );
  const lowStockItems = visibleData.filter(
    (med) => med.quantity + (updatedDeltas[med.batchId] || 0) < 5
  );

  const today = new Date();
  const cutoff = new Date();
  cutoff.setDate(today.getDate() + 45);
  const expireSoonItems = visibleData.filter((med) => {
    if (!med.expiry) return false;
    const d = new Date(med.expiry);
    return !isNaN(d.getTime()) && d <= cutoff;
  });

  const [page, setPage] = useState<number>(0);
  const [rowsPerPage, setRowsPerPage] = useState<number>(8);

  const [quantity, setQuantity] = useState<number | "">("");
  const [alertMessage, setAlertMessage] = useState<string>("");

  const alertWindow = (message: string) => {
    setAlertMessage(message);
    setTimeout(() => setAlertMessage(""), 2400);
  };

  const handleSubmitStock = async (
    event: React.FormEvent<HTMLFormElement>,
    batchId: string,
    batchNo: string,
    rate: number
  ) => {
    event.preventDefault();
    const stockInt = Number(quantity);
    if (!stockInt || stockInt <= 0) return;

    try {
      const res = await server.post("/tableRoute/add-med-stock", {
        batchId,
        stockInt,
        rate,
        batchNo,
      });
      alertWindow(res.data.message || "Stock updated!");
      setUpdatedDeltas((prev) => ({
        ...prev,
        [batchId]: (prev[batchId] || 0) + stockInt,
      }));
      setQuantity("");
    } catch (error: any) {
      alertWindow(error?.response?.data?.message || "Error adding stock.");
    }
  };

  const [confirmBatchId, setConfirmBatchId] = useState<string>("");

  const handleDelete = async (batchId: string, batchNo: string) => {
    try {
      const res = await server.delete("/tableRoute/delete-batch", {
        data: { batchId, batchNo },
      });
      setRemovedDeleted((prev) => [...prev, batchId]);
      setConfirmBatchId("");
      alertWindow(res.data?.message || "Batch archived!");
    } catch (error: any) {
      alertWindow(error?.response?.data?.message || "Failed to delete batch.");
    }
  };

  return (
    <div className="space-y-4">
      {/* Logistics Panel */}
      <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-[#193b4f]">Logistics</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-slate-100 border border-slate-200 rounded-md p-3 flex justify-between items-center">
            <div>
              <p className="text-xs text-slate-600">Total Stock</p>
              <p className="text-2xl font-bold text-[#193b4f]">{totalStock}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-600">Total Stock Amount</p>
              <p className="text-2xl font-bold text-[#193b4f]">
                ₹{Math.round(totalAmount)}
              </p>
            </div>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-md p-3">
            <h3 className="text-xs font-bold text-[#193b4f] mb-1.5">
              Low On Stock ({lowStockItems.length})
            </h3>
            <div className="max-h-20 overflow-y-auto divide-y divide-slate-200 text-xs">
              {lowStockItems.length > 0 ? (
                lowStockItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between py-1 text-red-600 font-medium"
                  >
                    <span className="truncate">
                      {idx + 1}. {item.batchToMedicine?.medicine_name}
                    </span>
                    <span className="ml-2 shrink-0">{item.quantity}</span>
                  </div>
                ))
              ) : (
                <p className="text-slate-500 py-1">None</p>
              )}
            </div>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-md p-3">
            <h3 className="text-xs font-bold text-[#193b4f] mb-1.5">
              Expiring Soon ({expireSoonItems.length})
            </h3>
            <div className="max-h-20 overflow-y-auto divide-y divide-slate-200 text-xs">
              {expireSoonItems.length > 0 ? (
                expireSoonItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between py-1 text-red-600 font-medium"
                  >
                    <span className="truncate">
                      {idx + 1}. {item.batchToMedicine?.medicine_name}
                    </span>
                    <span className="ml-2 shrink-0">
                      {item.expiry?.split("-").reverse().join("-")}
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

      {/* Filter Panel */}
      <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#193b4f]">Filter</h2>
          <ExportTable data={visibleData} tableType="inventory" />
        </div>
        <MedicineFilter meds={medicines} handleFilterData={handleFilterData} />
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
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
              ) : visibleData.length > 0 ? (
                visibleData
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((med, key) => {
                    const liveQty =
                      med.quantity + (updatedDeltas[med.batchId] || 0);
                    return (
                      <tr key={med.batchId || key} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          {page * rowsPerPage + key + 1}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#193b4f]">
                          {med.batchToMedicine?.medicine_name}
                        </td>
                        <td className="py-2.5 px-3 font-mono">{med.batchNo}</td>
                        <td className="py-2.5 px-3">
                          {med.batchToMedicine?.mfgBy}
                        </td>
                        <td className="py-2.5 px-3">
                          {med.batchToMedicine?.pack}
                        </td>
                        <td className="py-2.5 px-3">
                          {med.batchToMedicine?.hsnCode || "—"}
                        </td>
                        <td className="py-2.5 px-3">
                          {isAdmin ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 font-semibold">
                                {liveQty}
                              </DropdownMenuTrigger>
                              <DropdownMenuContent className="bg-white border border-slate-300 p-3 w-56 rounded-md shadow-lg">
                                <DropdownMenuLabel className="p-0 pb-2 text-xs font-bold">
                                  Add Medicine Stock
                                  {alertMessage && (
                                    <p className="text-[11px] text-emerald-700 mt-1">
                                      {alertMessage}
                                    </p>
                                  )}
                                </DropdownMenuLabel>
                                <DropdownMenuSeparator className="mb-2" />
                                <form
                                  className="flex items-center gap-2"
                                  onSubmit={(ev) =>
                                    handleSubmitStock(
                                      ev,
                                      med.batchId,
                                      med.batchNo,
                                      med.rate
                                    )
                                  }
                                >
                                  <Input
                                    type="number"
                                    min={1}
                                    value={quantity}
                                    required
                                    onChange={(e) =>
                                      setQuantity(
                                        e.target.value
                                          ? Number(e.target.value)
                                          : ""
                                      )
                                    }
                                    placeholder="Qty"
                                    className="h-8 text-xs"
                                  />
                                  <Button type="submit" size="sm">
                                    +
                                  </Button>
                                </form>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : (
                            <span className="font-semibold">{liveQty}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">{med.location}</td>
                        <td className="py-2.5 px-3">₹{med.mrp}</td>
                        <td className="py-2.5 px-3">₹{med.rate}</td>
                        <td className="py-2.5 px-3 font-semibold">
                          ₹{med.total_amount}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {med.expiry?.split("-").reverse().join("-")}
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {confirmBatchId === med.batchId ? (
                              <div className="inline-flex gap-1">
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() =>
                                    handleDelete(med.batchId, med.batchNo)
                                  }
                                >
                                  Sure?
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => setConfirmBatchId("")}
                                >
                                  No
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 w-7 p-0"
                                onClick={() => setConfirmBatchId(med.batchId)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
              ) : (
                <tr>
                  <td
                    colSpan={header.length}
                    className="py-8 text-center text-slate-500"
                  >
                    No Medicine Found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          rowsPerPageOptions={[8, 15, 25]}
          component="div"
          count={visibleData.length}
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

export default MedicineDataTable;
