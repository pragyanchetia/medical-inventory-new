"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/auth-context";
import { server } from "@/utils/server";
import { MemoMasterType } from "../../../../backend/src/shared/types";
import useLoading from "@/hooks/loader.hook";
import Loader from "../loader";
import { TablePagination } from "@mui/material";
import { FilePenLine } from "lucide-react";
import { Button } from "../ui/button";
import MemoFilter from "../filters/memo-filter";
import EditMemo from "../blocks/edit-memo";

const Memos = () => {
  const isLoading = useLoading();
  const { isAdmin } = useAuth();

  const header = [
    "Sl No",
    "Memo No",
    "Patient",
    "Phone No",
    "Address",
    "Diagnostics",
    "Doctor",
    "Date",
    "Discount",
    "GST",
    "Total",
    ...(isAdmin ? ["Edit"] : []),
  ];

  const [memo, setMemo] = useState<MemoMasterType[]>([]);
  const [filteredData, setFilteredData] = useState<MemoMasterType[]>([]);

  const handleFilterData = useCallback((next: MemoMasterType[]) => {
    setFilteredData([...next]);
    setPage(0);
  }, []);

  const [editMemo, setEditMemo] = useState<boolean>(false);
  const [editMemoId, setEditMemoId] = useState<string>("");
  const openEdit = useCallback((isTrue: boolean) => {
    setEditMemo(isTrue);
  }, []);

  useEffect(() => {
    const getMemos = async () => {
      try {
        const response = await server.get(`/memoRoute/get-memos`);
        setMemo(response.data);
      } catch (error) {
        console.log("Error fetching memos:", error);
      }
    };
    getMemos();
  }, [editMemo]);

  useEffect(() => {
    setFilteredData(memo);
  }, [memo]);

  const [page, setPage] = useState<number>(0);
  const [rowsPerPage, setRowsPerPage] = useState<number>(8);

  if (editMemo) {
    return <EditMemo openEdit={openEdit} memoId={editMemoId} />;
  }

  return (
    <Suspense fallback={<Loader />}>
      <div className="space-y-4">
        <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-[#193b4f]">Search</h2>
          <MemoFilter memo={memo} handleFilterData={handleFilterData} />
        </div>

        <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[860px]">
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
                    .map((m, key) => (
                      <tr key={m.memoNo || key} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          {page * rowsPerPage + key + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold">
                          {m.memoNo}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#193b4f]">
                          {m.patient_name}
                        </td>
                        <td className="py-2.5 px-3">{m.contact}</td>
                        <td className="py-2.5 px-3">{m.address}</td>
                        <td className="py-2.5 px-3">{m.diagnostics}</td>
                        <td className="py-2.5 px-3">{m.doctor_name}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {m.memoDate?.split("-").reverse().join("-")}
                        </td>
                        <td className="py-2.5 px-3">{m.total_discount}</td>
                        <td className="py-2.5 px-3">{m.total_gst}</td>
                        <td className="py-2.5 px-3 font-semibold">
                          ₹{m.grand_total}
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 px-3">
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 w-7 p-0"
                              onClick={() => {
                                openEdit(true);
                                setEditMemoId(m.memoNo);
                              }}
                            >
                              <FilePenLine className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))
                ) : (
                  <tr>
                    <td
                      colSpan={header.length}
                      className="py-8 text-center text-slate-500"
                    >
                      No Memo Found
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
    </Suspense>
  );
};

export default Memos;
