"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import * as z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { TotalsProps } from "./create-invoice";
import ReactToPrint from "react-to-print";
import CustomerReceipt from "../reciepts/customer-receipt";
import { server } from "@/utils/server";
import {
  GetMedicines,
  memoEditInput,
} from "../../../../backend/src/shared/types";
import InvoiceBillingForm from "../forms/invoice-form";
import { memoDetailsTypes } from "./add-new-memo";

const formSchema = z.object({});

interface handleEditProps {
  openEdit: (isTrue: boolean) => void;
  memoId: string;
}

const EditMemo = ({ openEdit, memoId }: handleEditProps) => {
  const [memoInputs, setMemoInputs] = useState<memoEditInput>();
  const [medicines, setMedicines] = useState<GetMedicines[]>([]);
  const [memoDetails, setMemoDetails] = useState<memoDetailsTypes>({
    patient_name: "",
    doctor_name: "",
    contact: "",
    diagnostics: "",
    address: "",
    transaction_id: "",
  });

  const [totals, setTotals] = useState<TotalsProps>({
    grandTotal: 0,
    totalDiscount: 0,
    totalGst: 0,
    grossPrice: 0,
    total_quantity: 0,
  });

  useEffect(() => {
    const getEditMemo = async () => {
      try {
        const res = await server.get(
          `/memoRoute/get-edited-memo?memoId=${encodeURIComponent(memoId)}`
        );
        if (res.data?.message) {
          alert(res.data.message);
          openEdit(false);
          return;
        }
        const fetched = res.data;
        setMemoInputs(fetched);
        setTotals({
          grandTotal: Number(fetched?.grand_total || 0),
          totalDiscount: Number(fetched?.total_discount || 0),
          totalGst: Number(fetched?.total_gst || 0),
          grossPrice: Number(fetched?.gross_amount || 0),
          total_quantity: Number(fetched?.total_quantity || 0),
        });
        const initialMeds: GetMedicines[] = (fetched?.memo_prices || []).map(
          (src: any) => ({
            batchId: src.batchId,
            batchNo: src.batchNo,
            expiry: src.expiry,
            quantity: src.quantity,
            availableStock: src.availableStock,
            mrp: src.mrp,
            rate: src.rate,
            discount: src.discount,
            gst: src.gst,
            total_amount: src.total_price,
            total_updated_amount: src.total_price,
            batchToMedicine: {
              medicine_name: src.medicine_name,
              pack: src.pack,
              hsnCode: src.hsnCode,
              mfgBy: src.mfgBy,
            },
          })
        );
        setMedicines(initialMeds);
      } catch (error: any) {
        console.log(error);
        alert(
          error?.response?.data?.message || "Failed to load memo for editing."
        );
        openEdit(false);
      }
    };

    getEditMemo();
  }, [memoId, openEdit]);

  const handlePatientChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setMemoInputs((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleTotals = useCallback(
    (gross: number, gt: number, td: number, gst: number, tq?: number) => {
      setTotals((prev) => ({
        ...prev,
        grossPrice: gross,
        grandTotal: gt,
        totalDiscount: td,
        totalGst: gst,
        total_quantity: tq ?? prev.total_quantity,
      }));
    },
    []
  );

  const componentRef = useRef<HTMLDivElement>(null);
  const reactToPrintRef = useRef<any>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<string>("");

  const alertWindow = (message: string) => {
    setAlertMessage(message);
    setTimeout(() => setAlertMessage(""), 3000);
  };

  const onSubmit = async (
    _values: z.infer<typeof formSchema>,
    currentMedicines: GetMedicines[],
    currentTotals: TotalsProps
  ) => {
    const patientName = String(memoInputs?.patient_name || "").trim();
    const doctorName = String(memoInputs?.doctor_name || "").trim();
    const contact = String(memoInputs?.contact ?? "").trim();

    if (!patientName || !doctorName || !contact) {
      alertWindow("Patient Name, Doctor Name, and Phone No are required!");
      return;
    }

    if (!currentMedicines || currentMedicines.length === 0) {
      alertWindow("Select Medicines!");
      return;
    }

    for (const med of currentMedicines) {
      if (!Number.isInteger(med.quantity) || med.quantity <= 0) {
        alertWindow(
          `Enter a valid positive quantity for ${
            med.batchToMedicine?.medicine_name || med.batchNo
          }!`
        );
        return;
      }
      if (med.availableStock !== undefined && med.quantity > med.availableStock) {
        alertWindow(
          `Insufficient stock for ${
            med.batchToMedicine?.medicine_name || med.batchNo
          } (max ${med.availableStock})!`
        );
        return;
      }
    }

    if (!Number.isFinite(currentTotals.grandTotal)) {
      alertWindow("Select medicine quantity!");
      return;
    }

    const data = {
      memoNo: memoId,
      memoDate: memoInputs?.memoDate,
      patient_name: patientName,
      doctor_name: doctorName,
      contact,
      diagnostics: String(memoInputs?.diagnostics || "").trim(),
      address: String(memoInputs?.address || "").trim(),
      transaction_id: String(memoInputs?.transaction_id || "").trim(),
      gross_amount: currentTotals.grossPrice,
      total_discount: currentTotals.totalDiscount,
      total_gst: currentTotals.totalGst,
      grand_total: currentTotals.grandTotal,
      total_quantity: currentTotals.total_quantity,
      memo_prices: currentMedicines.map((med) => ({
        batchId: med.batchId,
        memoNo: memoId,
        medicine_name: med.batchToMedicine?.medicine_name,
        batchNo: med.batchNo,
        quantity: med.quantity,
        mrp: med.mrp,
        rate: med.rate,
        gst: med.gst,
        discount: med.discount,
        expiry: med.expiry,
        pack: med.batchToMedicine?.pack,
        hsnCode: med.batchToMedicine?.hsnCode
          ? String(med.batchToMedicine.hsnCode)
          : undefined,
        mfgBy: med.batchToMedicine?.mfgBy,
        total_price: Number.isFinite(med.total_updated_amount)
          ? med.total_updated_amount
          : Math.round(med.quantity * med.mrp * 100) / 100,
      })),
    };

    setIsSubmitting(true);
    try {
      setMemoDetails({
        patient_name: patientName,
        doctor_name: doctorName,
        contact,
        diagnostics: String(memoInputs?.diagnostics || ""),
        address: String(memoInputs?.address || ""),
        transaction_id: String(memoInputs?.transaction_id || ""),
      });

      const res = await server.put(`/memoRoute/set-memo`, data);
      alertWindow(res.data?.message || "Memo Updated Successfully!");

      setTimeout(() => {
        if (reactToPrintRef.current) {
          reactToPrintRef.current.handlePrint();
        }
        openEdit(false);
      }, 100);
    } catch (error: any) {
      console.log(error);
      alertWindow(error?.response?.data?.message || "Failed to update memo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
  });

  const formField = [
    {
      name: "memo_no",
      type: "text",
      Label: "Memo No",
      ph: "Memo No",
      value: memoId,
    },
    {
      name: "patient_name",
      type: "text",
      Label: "Patient Name",
      ph: "Enter Patient name",
      value: memoInputs?.patient_name || "",
    },
    {
      name: "doctor_name",
      type: "text",
      Label: "Doctor Name",
      ph: "Enter Doctor name",
      value: memoInputs?.doctor_name || "",
    },
    {
      name: "contact",
      type: "tel",
      Label: "Phone No",
      ph: "Enter Phone Number",
      value: memoInputs?.contact ?? "",
    },
    {
      name: "diagnostics",
      type: "text",
      Label: "Diagnostics",
      ph: "Enter Diagnostics",
      value: memoInputs?.diagnostics || "",
    },
    {
      name: "address",
      type: "text",
      Label: "Address",
      ph: "Enter Address",
      value: memoInputs?.address || "",
    },
    {
      name: "transaction_id",
      type: "text",
      Label: "Transaction Id",
      ph: "Enter Transaction Id",
      value: memoInputs?.transaction_id || "",
    },
  ];

  const handleSelectedMedicines = (selectedMedicines: GetMedicines[]) => {
    setMedicines((prev) => {
      const prevByBatch = new Map(prev.map((m) => [m.batchId, m]));
      return selectedMedicines.map((med) => {
        const existing = prevByBatch.get(med.batchId);
        if (existing) return existing;
        const available = med.quantity;
        const initialQty = available > 0 ? 1 : 0;
        return {
          ...med,
          availableStock: available,
          quantity: initialQty,
          total_updated_amount: Math.round(initialQty * med.mrp * 100) / 100,
        };
      });
    });
  };

  const handleSelectedMedicineQuantity = (
    batchId: string,
    quantity: number
  ) => {
    setMedicines((prev) =>
      prev.map((med) => {
        if (med.batchId !== batchId) return med;
        const clamped =
          med.availableStock !== undefined
            ? Math.min(quantity, med.availableStock)
            : quantity;
        return {
          ...med,
          quantity: clamped,
          total_updated_amount: Math.round(clamped * med.mrp * 100) / 100,
        };
      })
    );
  };

  return (
    <div className="p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openEdit(false)}
          >
            Back
          </Button>
          <h1 className="text-lg font-bold text-[#193b4f]">
            Edit Customer Receipt
          </h1>
        </div>
        {alertMessage && (
          <span className="px-3 py-1 rounded bg-amber-100 border border-amber-300 text-xs font-semibold text-amber-900">
            {alertMessage}
          </span>
        )}
      </div>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((values) =>
            onSubmit(values, medicines, totals)
          )}
          className="space-y-4"
        >
          <div className="bg-white border border-slate-300 rounded-lg p-5 shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              {formField.map((fld: any, id) => (
                <FormField
                  control={form.control}
                  key={id}
                  name={fld.name as never}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">
                        {fld.Label}
                      </FormLabel>
                      <FormControl>
                        {fld.name === "memo_no" ? (
                          <Input
                            type={fld.type}
                            value={memoId}
                            placeholder={fld.ph}
                            readOnly
                            disabled
                          />
                        ) : (
                          <Input
                            type={fld.type}
                            placeholder={fld.ph}
                            {...field}
                            value={fld.value}
                            onChange={(e) => handlePatientChange(e)}
                          />
                        )}
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />
              ))}
            </div>
          </div>

          <InvoiceBillingForm
            stockOnly={true}
            selectedMedicines={medicines}
            handleSelectedMedicineQuantity={handleSelectedMedicineQuantity}
            handleSelectedMedicines={handleSelectedMedicines}
            totals={totals}
            handleTotals={handleTotals}
          />

          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : "Update & Print Memo"}
            </Button>
            <ReactToPrint
              ref={reactToPrintRef}
              content={() => componentRef.current}
              documentTitle={`memo_${memoId}`}
              pageStyle="print"
            />
          </div>
        </form>
      </Form>

      <div ref={componentRef} className="hidden print:block">
        <CustomerReceipt
          medicines={medicines}
          totals={totals}
          memoDetails={memoDetails}
          memoNo={memoId}
        />
      </div>
    </div>
  );
};

export default EditMemo;
