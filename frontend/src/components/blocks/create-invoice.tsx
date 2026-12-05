"use client";

import React, { useCallback, useState, useRef } from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import ReactToPrint from "react-to-print";
import VendorReceipt from "../reciepts/vendor-receipt";
import VendorSelector from "@/components/vendor-selector";
import { zodResolver } from "@hookform/resolvers/zod";
import { server } from "@/utils/server";
import { GetMedicines } from "../../../../backend/src/shared/types";
import InvoiceBillingForm from "../forms/invoice-form";

export const formSchema = z.object({
  invoiceNo: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  invoiceDate: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
});

export interface TotalsProps {
  grandTotal: number;
  totalDiscount: number;
  totalGst: number;
  grossPrice: number;
  total_quantity: number;
}

export interface VendorProps {
  vendorId: string | undefined;
  vendorName: string | undefined;
  vendorAdd: string | undefined;
  vendorPh: string | undefined;
  vendorDlno: string | undefined;
  vendorGstin: string | undefined;
  invoiceNo: string | undefined;
  invoiceDate: string | undefined;
}

const CreateInvoice = () => {
  const today = new Date();
  const date = new Intl.DateTimeFormat("en-GB").format(today);

  const [medicines, setMedicines] = useState<GetMedicines[]>([]);

  const [vendorDetails, setVendorDetails] = useState<VendorProps>({
    vendorId: "",
    vendorName: "",
    vendorAdd: "",
    vendorPh: "",
    vendorDlno: "",
    vendorGstin: "",
    invoiceNo: "",
    invoiceDate: "",
  });

  const handleVendor = useCallback(
    (
      vendorId: string | undefined,
      vendorName: string | undefined,
      vendorAdd: string | undefined,
      vendorPh: string | undefined,
      vendorDlno: string | undefined,
      vendorGstin: string | undefined
    ) => {
      setVendorDetails((prev) => ({
        ...prev,
        vendorId,
        vendorName,
        vendorAdd,
        vendorPh,
        vendorDlno,
        vendorGstin,
      }));
    },
    []
  );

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

  const handleSelectedMedicines = (selectedMedicines: GetMedicines[]) => {
    setMedicines((prev) => {
      const prevByBatch = new Map(prev.map((m) => [m.batchId, m]));
      return selectedMedicines.map((med) => {
        const existing = prevByBatch.get(med.batchId);
        if (existing) return existing;
        const initialQty = 1;
        return {
          ...med,
          availableStock: med.quantity,
          quantity: initialQty,
          total_updated_amount: Math.round(initialQty * med.rate * 100) / 100,
        };
      });
    });
  };

  const handleSelectedMedicineQuantity = (
    batchId: string,
    quantity: number
  ) => {
    setMedicines((prev) =>
      prev.map((med) =>
        med.batchId === batchId
          ? {
              ...med,
              quantity,
              total_updated_amount: Math.round(quantity * med.rate * 100) / 100,
            }
          : med
      )
    );
  };

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      invoiceNo: "",
      invoiceDate: "",
    },
  });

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
    currentTotals: TotalsProps,
    currentVendor: VendorProps
  ) => {
    if (!currentVendor.vendorId) {
      alertWindow("Please select a wholesaler!");
      return;
    }

    if (currentMedicines.length === 0) {
      alertWindow("Please add medicines!");
      return;
    }

    const invalidItem = currentMedicines.find(
      (med) => !Number.isInteger(med.quantity) || med.quantity <= 0
    );
    if (invalidItem) {
      alertWindow(
        `Please enter a valid positive quantity for ${
          invalidItem.batchToMedicine?.medicine_name || invalidItem.batchNo
        }!`
      );
      return;
    }

    if (!Number.isFinite(currentTotals.grandTotal)) {
      alertWindow("Please enter valid medicine quantities!");
      return;
    }

    const data = {
      ...values,
      gross_amount: currentTotals.grossPrice,
      grand_total: currentTotals.grandTotal,
      total_discount: currentTotals.totalDiscount,
      total_gst: currentTotals.totalGst,
      vendor: currentVendor.vendorId,
      invoice_No: values.invoiceNo.trim(),
      invoice_date: values.invoiceDate.trim(),
      invoice_details: currentMedicines.map((med) => ({
        batchId: med.batchId,
        medicine_name: med.batchToMedicine?.medicine_name,
        medicine_type: med.batchToMedicine?.medicine_type || null,
        batchNo: med.batchNo,
        quantity: med.quantity,
        mrp: med.mrp,
        rate: med.rate,
        gst: med.gst,
        discount: med.discount,
        expiry: med.expiry,
        total_med_amount:
          Number.isFinite(med.total_updated_amount)
            ? med.total_updated_amount
            : Math.round(med.quantity * med.rate * 100) / 100,
      })),
    };

    setIsSubmitting(true);
    try {
      setVendorDetails((prev) => ({
        ...prev,
        invoiceNo: values.invoiceNo.trim(),
        invoiceDate: values.invoiceDate.trim(),
      }));

      const res = await server.post(`/invoiceRoute/create-invoice`, data);
      alertWindow(res.data?.message || "New Invoice Created Successfully!");

      // Trigger print only after backend confirms persistence
      setTimeout(() => {
        if (reactToPrintRef.current) {
          reactToPrintRef.current.handlePrint();
        }
        setMedicines([]);
        form.reset({ invoiceNo: "", invoiceDate: "" });
      }, 100);
    } catch (error: any) {
      alertWindow(
        error?.response?.data?.message || "Failed to create invoice"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#193b4f]">Create Invoice</h1>
        {alertMessage && (
          <span className="px-3 py-1 rounded bg-amber-100 border border-amber-300 text-xs font-semibold text-amber-900">
            {alertMessage}
          </span>
        )}
      </div>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((values) => {
            onSubmit(values, medicines, totals, vendorDetails);
          })}
          className="space-y-5"
        >
          <VendorSelector handleVendor={handleVendor} form={form} />

          <InvoiceBillingForm
            stockOnly={false}
            selectedMedicines={medicines}
            handleSelectedMedicineQuantity={handleSelectedMedicineQuantity}
            handleSelectedMedicines={handleSelectedMedicines}
            totals={totals}
            handleTotals={handleTotals}
          />

          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : "Print Invoice"}
            </Button>
            <ReactToPrint
              ref={reactToPrintRef}
              content={() => componentRef.current}
              documentTitle={`invoice_${date}`}
              pageStyle="print"
            />
          </div>
        </form>
      </Form>

      <div ref={componentRef} className="hidden print:block">
        <VendorReceipt
          medicines={medicines}
          totals={totals}
          vendorDetails={vendorDetails}
        />
      </div>
    </div>
  );
};

export default CreateInvoice;
