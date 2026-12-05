"use client";

import React, { useEffect } from "react";
import { Input } from "@/components/ui/input";
import { GetMedicines } from "../../../../backend/src/shared/types";
import { TotalsProps } from "../blocks/create-invoice";
import MedicineListStocked from "../select-medicine";

export interface MedicineSelected extends GetMedicines {
  selected: boolean;
}

interface MedicinesBillProps {
  stockOnly: boolean;
  totals: TotalsProps;
  selectedMedicines: GetMedicines[];
  handleSelectedMedicineQuantity: (batchNo: string, quantity: number) => void;
  handleSelectedMedicines: (selectedMedicines: GetMedicines[]) => void;
  handleTotals: (
    gross: number,
    gt: number,
    td: number,
    gst: number,
    tq: number
  ) => void;
}

const InvoiceBillingForm: React.FC<MedicinesBillProps> = ({
  stockOnly,
  selectedMedicines,
  handleSelectedMedicineQuantity,
  handleSelectedMedicines,
  handleTotals,
  totals,
}) => {
  const header = [
    "Particulars",
    "Pack",
    "HSN",
    "MFG By",
    "Batch No",
    "Expiry",
    "Qty",
    "MRP",
    "Rate",
    "Disc %",
    "GST %",
    "Amount",
  ];

  useEffect(() => {
    if (!selectedMedicines || selectedMedicines.length === 0) {
      handleTotals(0, 0, 0, 0, 0);
      return;
    }

    let grossPrice = 0;
    let totalDiscount = 0;
    let totalGst = 0;
    let totalQuantity = 0;

    for (const curr of selectedMedicines) {
      const qty = Number.isFinite(curr.quantity) && curr.quantity > 0 ? curr.quantity : 0;
      const unitPrice = stockOnly ? Number(curr.mrp || 0) : Number(curr.rate || 0);
      const lineAmount = Number.isFinite(curr.total_updated_amount)
        ? curr.total_updated_amount
        : qty * unitPrice;
      const discPct = Number.isFinite(curr.discount) ? curr.discount : 0;
      const gstPct = Number.isFinite(curr.gst) ? curr.gst : 0;

      grossPrice += lineAmount;
      totalDiscount += lineAmount * (discPct / 100);
      totalGst += lineAmount * (gstPct / 100);
      totalQuantity += qty;
    }

    const grandTotal = Math.max(0, grossPrice + totalGst - totalDiscount);

    const discount = Math.round(totalDiscount * 100) / 100;
    const gst = Math.round(totalGst * 100) / 100;
    const gross = Math.round(grossPrice * 100) / 100;
    const grand = Math.round(grandTotal * 100) / 100;
    const quantity = Math.round(totalQuantity);

    handleTotals(gross, grand, discount, gst, quantity);
  }, [handleTotals, selectedMedicines, stockOnly]);

  return (
    <div className="space-y-4 w-full">
      <div className="bg-white border border-slate-300 rounded-lg p-5 shadow-sm space-y-4">
        <MedicineListStocked
          stockOnly={stockOnly}
          selectedMedicines={selectedMedicines as GetMedicines[]}
          handleSelectedMedicines={handleSelectedMedicines}
        />

        <div className="w-full overflow-x-auto border border-slate-300 rounded-md">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#405D72] text-[#efefef] text-xs font-semibold">
                {header.map((head, key) => (
                  <th key={key} className="py-2.5 px-3 whitespace-nowrap">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs bg-white">
              {selectedMedicines?.length > 0 ? (
                selectedMedicines.map((med) => (
                  <tr key={med.batchId || med.batchNo} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-[#193b4f]">
                      {med?.batchToMedicine?.medicine_name}
                    </td>
                    <td className="py-2.5 px-3">
                      {med.batchToMedicine?.pack}
                    </td>
                    <td className="py-2.5 px-3">
                      {med.batchToMedicine?.hsnCode || "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      {med.batchToMedicine?.mfgBy}
                    </td>
                    <td className="py-2.5 px-3 font-mono">{med.batchNo}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {med.expiry?.split("-").reverse().join("-")}
                    </td>
                    <td className="py-1.5 px-3">
                      <Input
                        type="number"
                        placeholder="qty"
                        min={1}
                        max={stockOnly && med.availableStock ? med.availableStock : undefined}
                        className="w-20 h-8 text-xs"
                        value={
                          Number.isFinite(med.quantity) && med.quantity > 0
                            ? med.quantity
                            : ""
                        }
                        onChange={(e) => {
                          const raw = e.target.valueAsNumber;
                          const safeQty = Number.isNaN(raw)
                            ? 0
                            : Math.max(0, Math.floor(raw));
                          handleSelectedMedicineQuantity(med.batchId, safeQty);
                        }}
                      />
                    </td>
                    <td className="py-2.5 px-3">₹{med.mrp}</td>
                    <td className="py-2.5 px-3">₹{med.rate}</td>
                    <td className="py-2.5 px-3">{med.discount}%</td>
                    <td className="py-2.5 px-3">{med.gst}%</td>
                    <td className="py-2.5 px-3 font-semibold">
                      ₹{Number(med.total_updated_amount || 0).toFixed(2)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={header.length}
                    className="py-8 text-center text-sm text-slate-500"
                  >
                    Nothing Selected
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-end">
        <div className="w-full sm:w-80 rounded-lg bg-white border border-slate-300 shadow-sm p-4 space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">Gross:</span>
            <span className="font-semibold">
              ₹{Number(totals.grossPrice || 0).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Discount:</span>
            <span className="font-semibold">
              ₹{Number(totals.totalDiscount || 0).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">GST:</span>
            <span className="font-semibold">
              ₹{Number(totals.totalGst || 0).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-200 text-base font-bold text-[#193b4f]">
            <span>Grand Total:</span>
            <span>₹{Number(totals.grandTotal || 0).toFixed(2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InvoiceBillingForm;
