
import React from "react";

 
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/auth-context";
import { memoDetailsTypes } from "../blocks/add-new-memo";
import { TotalsProps } from "../blocks/create-invoice";
import { GetMedicines } from "../../../../backend/src/shared/types";

type CustomerReceiptType = {
  medicines: GetMedicines[];
  totals: TotalsProps;
  memoDetails: memoDetailsTypes | undefined;
  memoNo: string;
};

const CustomerReceipt: React.FC<CustomerReceiptType> = ({
  medicines,
  totals,
  memoDetails,
  memoNo
}) => { 
  const { shop } = useAuth(); 
 
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const today = new Date();
  const month = months[today.getMonth()];
  const year = today.getFullYear();
  const date = today.getDate();
  const formatDate = `${month} ${date}, ${year}`;

  const th = "text-left text-[12px] font-bold py-2 pl-2 border-r-[1px] border-black";
  const tr = "py-2 pl-2 text-[12px] border-r-[1px] border-black";

  return (
    <div className="mt-5 space-y-4">
      <div className="flex justify-center items-center flex-col gap-2">
        <h1 className="uppercase text-4xl text-center">
          {shop?.shop_name || "Medical Store"}
        </h1>
        {shop?.address && (
          <p className="uppercase text-[1rem] text-center">{shop.address}</p>
        )}
        <p className="uppercase text-[1rem] text-center">
          D.L. No: {shop?.dl_no || "—"}, GSTIN: {shop?.gstin || "—"}
        </p>
        {shop?.primary_phone && (
          <p className="text-[0.85rem] text-center">
            Contact: {shop.primary_phone}
            {shop.alternate_phone ? ` / ${shop.alternate_phone}` : ""}
          </p>
        )}
      </div>
        <p className="uppercase text-[1rem] text-center">
        GST INVOICE
        </p>
      <div className="grid grid-cols-2 px-5 border-gray-700 border-[1px] text-[.7rem]">
        <div className="p-3 space-y-1 font-semibold border-gray-700 border-r-[1px] ">
          <p className="p-0 mb-1 text-[1rem] font-bold">Patient Details:</p>
          <p>Patient Name: {memoDetails?.patient_name}</p>
          <p>Doctor Name: {memoDetails?.doctor_name}</p>
          <p>Diagnostics: {memoDetails?.diagnostics}</p>
          <p>Address: {memoDetails?.address}</p>
          <p>Phone Number: {memoDetails?.contact}</p>
          <p>Transaction Id: {memoDetails?.transaction_id}</p>
        </div>
        <div className="space-y-1 p-3 text-end">
          <p className="p-0 mb-1">Memo No: {memoNo}</p>
          <p className="p-0 mb-1">Date: {formatDate}</p>
          <div className="p-0 mb-1 text-end opacity-30 font-bold text-[1.3rem] leading-7">Debit</div>
        </div>
      </div>

      <p className="leading-5 text-[.8rem]">
        All items below corresponds to stock added on {formatDate}. 
      </p>

      <table className="w-full my-12 border-[1px] border-black">
        <thead>
          <tr className="border-b-[1px] border-black">
            <th className={cn(th)}>Sl.</th>
            <th className={cn(th)}>Particulars</th>
            <th className={cn(th)}>Pack</th>
            <th className={cn(th)}>Mfg By</th>
            <th className={cn(th)}>Batch No</th>
            <th className={cn(th)}>Expiry</th>
            <th className={cn(th)}>Qty</th>
            <th className={cn(th)}>MRP</th>
            <th className={cn(th)}>Rate</th>
            <th className={cn(th)}>Disc&#x25;</th>
            <th className={cn(th)}>GST&#x25;</th>
            <th className={cn(th)}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {medicines?.map((meds, key) => (
            <tr key={meds.batchNo || key}>
              <td className={cn(tr)}>{key + 1}</td>
              <td className={cn(tr)}>{meds.batchToMedicine?.medicine_name}</td>
              <td className={cn(tr)}>{meds.batchToMedicine?.pack}</td>
              <td className={cn(tr)}>{meds.batchToMedicine?.mfgBy}</td>
              <td className={cn(tr)}>{meds.batchNo}</td>
              <td className={cn(tr)}>
                {meds.expiry?.split("-").reverse().join("-")}
              </td>
              <td className={cn(tr, "text-end pr-2")}>{meds.quantity}</td>
              <td className={cn(tr, "text-end pr-2")}>&#x20B9;{meds.mrp}</td>
              <td className={cn(tr, "text-end pr-2")}>&#x20B9;{meds.rate}</td>
              <td className={cn(tr, "text-end pr-2")}>{meds.discount}&#x25;</td>
              <td className={cn(tr, "text-end pr-2")}>{meds.gst}&#x25;</td>
              <td className={cn(tr, "text-end pr-2")}>
                &#x20B9;
                {Number(
                  meds.total_updated_amount ?? meds.mrp * meds.quantity
                ).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="text-end pr-11 py-3 border-[1px] border-black text-[1rem]">
        <p>Total: &#x20B9;{Number(totals.grossPrice || 0).toFixed(2)}</p>
        <p>Discount: &#x20B9;{Number(totals.totalDiscount || 0).toFixed(2)}</p>
        <p>Gst: &#x20B9;{Number(totals.totalGst || 0).toFixed(2)}</p>
        <p className="font-semibold text-[1.25rem]">
          Grand Total: &#x20B9;{Number(totals.grandTotal || 0).toFixed(2)}
        </p>
      </div> 
      <div className="h-px bg-gray-300 my-4" />
    </div>
  );
};

export default CustomerReceipt;
