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
import InvoiceBillingForm from "../forms/invoice-form";
import { TotalsProps } from "./create-invoice";
import ReactToPrint from "react-to-print";
import CustomerReceipt from "../reciepts/customer-receipt";
import { server } from "@/utils/server";
import { useAuth } from "@/hooks/auth-context";
import { GetMedicines } from "../../../../backend/src/shared/types";

const formSchema = z.object({
  patient_name: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  doctor_name: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  diagnostics: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  contact: z
    .string({ required_error: "This field is required!" })
    .trim()
    .refine(
      (val) => {
        const digits = val.replace(/\D/g, "");
        return digits.length >= 10 && digits.length <= 15;
      },
      { message: "Enter a valid 10-15 digit phone number!" }
    ),
  address: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  transaction_id: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
});

const defaultValues = {
  patient_name: "",
  doctor_name: "",
  diagnostics: "",
  contact: "",
  address: "",
  transaction_id: "",
};

export type memoDetailsTypes = {
  patient_name: string;
  doctor_name: string;
  contact: string;
  diagnostics: string;
  address: string;
  transaction_id: string;
};

const CreateMemo = () => {
  const { shop } = useAuth();
  const today = new Date();
  const date = new Intl.DateTimeFormat("en-GB").format(today);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues,
  });
  const [memoNo, setMemoNo] = useState<string>("");
  const [refreshCounter, setRefreshCounter] = useState<number>(0);

  const datepart = new Date();
  const year = String(datepart.getFullYear()).slice(-2);
  const month = String(datepart.getUTCMonth() + 1).padStart(2, "0");

  const shopPrefix =
    shop?.shop_name
      ?.split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "MM";

  const [memoDetails, setMemoDetails] = useState<memoDetailsTypes>({
    patient_name: "",
    doctor_name: "",
    contact: "",
    diagnostics: "",
    address: "",
    transaction_id: "",
  });

  useEffect(() => {
    const fetchMemoCount = async () => {
      try {
        const res = await server.get(`/memoRoute`);
        setMemoNo(`${shopPrefix}${year}${month}${res.data.memoCount}`);
      } catch (error) {
        console.log("Client-Side Fetch Error!", error);
      }
    };
    fetchMemoCount();
  }, [month, year, shopPrefix, refreshCounter]);

  const [medicines, setMedicines] = useState<GetMedicines[]>([]);

  const [totals, setTotals] = useState<TotalsProps>({
    grandTotal: 0,
    totalDiscount: 0,
    totalGst: 0,
    grossPrice: 0,
    total_quantity: 0,
  });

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
    values: z.infer<typeof formSchema>,
    currentMedicines: GetMedicines[],
    currentTotals: TotalsProps
  ) => {
    if (!memoNo) {
      alertWindow("Memo number is still loading. Please try again.");
      return;
    }

    if (currentMedicines.length === 0) {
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
      ...values,
      memoNo,
      gross_amount: currentTotals.grossPrice,
      total_discount: currentTotals.totalDiscount,
      total_gst: currentTotals.totalGst,
      grand_total: currentTotals.grandTotal,
      total_quantity: currentTotals.total_quantity,
      memo_prices: currentMedicines.map((med) => ({
        batchId: med.batchId,
        medicine_name: med.batchToMedicine?.medicine_name,
        batchNo: med.batchNo,
        pack: med.batchToMedicine?.pack,
        hsnCode: med.batchToMedicine?.hsnCode
          ? String(med.batchToMedicine.hsnCode)
          : undefined,
        mfgBy: med.batchToMedicine?.mfgBy,
        expiry: med.expiry,
        quantity: med.quantity,
        mrp: med.mrp,
        rate: med.rate,
        gst: med.gst,
        discount: med.discount,
        total_price: Number.isFinite(med.total_updated_amount)
          ? med.total_updated_amount
          : Math.round(med.quantity * med.mrp * 100) / 100,
      })),
    };

    setIsSubmitting(true);
    try {
      setMemoDetails({ ...values });
      const res = await server.post(`/memoRoute/add-new-memo`, data);
      alertWindow(res.data?.message || "Memo Created Successfully!");

      // Print only after backend confirms persistence, then reset form
      setTimeout(() => {
        if (reactToPrintRef.current) {
          reactToPrintRef.current.handlePrint();
        }
        setMedicines([]);
        form.reset(defaultValues);
        setRefreshCounter((c) => c + 1);
      }, 100);
    } catch (error: any) {
      alertWindow(error?.response?.data?.message || "Failed to create memo");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formField = [
    {
      name: "memo_no",
      type: "text",
      Label: "Memo No",
      ph: "Memo number",
    },
    {
      name: "patient_name",
      type: "text",
      Label: "Patient Name",
      ph: "Enter Patient name",
    },
    {
      name: "doctor_name",
      type: "text",
      Label: "Doctor Name",
      ph: "Enter Doctor name",
    },
    {
      name: "contact",
      type: "tel",
      Label: "Phone No",
      ph: "Enter 10-digit Phone Number",
    },
    {
      name: "diagnostics",
      type: "text",
      Label: "Diagnostics",
      ph: "Enter Diagnostics",
    },
    {
      name: "address",
      type: "text",
      Label: "Address",
      ph: "Enter Address",
    },
    {
      name: "transaction_id",
      type: "text",
      Label: "Transaction Id",
      ph: "Enter Transaction Id",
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
    <div className="max-w-7xl mx-auto p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#193b4f]">Customer Receipt</h1>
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
          className="space-y-5"
        >
          <div className="bg-white border border-slate-300 rounded-lg p-5 shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              {formField.map((fld, id) => (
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
                            value={memoNo}
                            placeholder={fld.ph}
                            readOnly
                            disabled
                          />
                        ) : (
                          <Input
                            type={fld.type}
                            placeholder={fld.ph}
                            {...field}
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
              {isSubmitting ? "Submitting..." : "Print Memo"}
            </Button>
            <ReactToPrint
              ref={reactToPrintRef}
              content={() => componentRef.current}
              documentTitle={`memo_${date}`}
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
          memoNo={memoNo}
        />
      </div>
    </div>
  );
};

export default CreateMemo;
