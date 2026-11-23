"use client";

import React, { useState } from "react";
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
import { server } from "@/utils/server";

const formSchema = z.object({
  medicine_name: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  pack: z
    .string({ message: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  mfgBy: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  batchNo: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  quantity: z.coerce
    .number({ message: "This field is required!" })
    .int({ message: "Quantity must be a whole number!" })
    .min(1, { message: "Quantity must be at least 1!" }),
  location: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  mrp: z.coerce
    .number({ message: "This field is required!" })
    .positive({ message: "MRP must be greater than 0!" }),
  rate: z.coerce
    .number({ message: "This field is required!" })
    .positive({ message: "Rate must be greater than 0!" }),
  gst: z.coerce
    .number({ message: "This field is required!" })
    .min(0, { message: "GST cannot be negative!" })
    .max(100, { message: "GST cannot exceed 100%!" }),
  discount: z.coerce
    .number({ message: "This field is required!" })
    .min(0, { message: "Discount cannot be negative!" })
    .max(100, { message: "Discount cannot exceed 100%!" }),
  expiry: z
    .string({ required_error: "This field is required!" })
    .min(1, { message: "This field is Required!" })
    .refine(
      (val) => {
        const parsed = new Date(val);
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        return !isNaN(parsed.getTime()) && parsed > todayStart;
      },
      { message: "Expiry Date must be in the future!" }
    ),
});

const defaultValues = {
  medicine_name: "",
  pack: "",
  mfgBy: "",
  batchNo: "",
  quantity: "" as unknown as number,
  location: "",
  mrp: "" as unknown as number,
  rate: "" as unknown as number,
  gst: "" as unknown as number,
  discount: "" as unknown as number,
  expiry: "",
};

const MedicineForm = () => {
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues,
  });

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<string>("");
  const [alertError, setAlertError] = useState<boolean>(false);

  const alertWindow = (message: string, isError = false) => {
    setAlertMessage(message);
    setAlertError(isError);
    setTimeout(() => setAlertMessage(""), 3000);
  };

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    setIsSubmitting(true);
    try {
      const res = await server.post(`/tableRoute/add-new-med`, values);
      alertWindow(res.data?.message || "Medicine added successfully!", false);
      if (res.status === 201) {
        form.reset(defaultValues);
      }
    } catch (error: any) {
      alertWindow(
        error?.response?.data?.message || "Error adding medicine",
        true
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const formField = [
    {
      name: "medicine_name",
      type: "text",
      Label: "Medicine Name",
      ph: "Enter medicine name",
    },
    { name: "pack", type: "text", Label: "Pack (gm|ml)", ph: "Enter pack" },
    { name: "mfgBy", type: "text", Label: "MFG by", ph: "Enter mfg" },
    { name: "batchNo", type: "text", Label: "Batch No", ph: "Enter batch no" },
    {
      name: "quantity",
      type: "number",
      Label: "Quantity",
      ph: "Enter quantity",
      step: "1",
    },
    {
      name: "location",
      type: "text",
      Label: "Location",
      ph: "Enter location",
    },
    { name: "mrp", type: "number", Label: "MRP (Rs)", ph: "Enter mrp", step: "0.01" },
    { name: "rate", type: "number", Label: "Rate (Rs)", ph: "Enter rate", step: "0.01" },
    { name: "gst", type: "number", Label: "GST (%)", ph: "Enter gst", step: "0.01" },
    {
      name: "discount",
      type: "number",
      Label: "Discount (%)",
      ph: "Enter discount",
      step: "0.01",
    },
    { name: "expiry", type: "date", Label: "Expiry Date", ph: "" },
  ];

  return (
    <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm space-y-4">
      {alertMessage && (
        <div
          className={`px-3.5 py-2 rounded border text-xs font-semibold ${
            alertError
              ? "bg-red-50 border-red-300 text-red-900"
              : "bg-emerald-50 border-emerald-300 text-emerald-900"
          }`}
        >
          {alertMessage}
        </div>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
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
                      <Input
                        type={fld.type}
                        step={fld.step}
                        placeholder={fld.ph}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />
            ))}
          </div>

          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Submitting..." : "Add Medicine"}
          </Button>
        </form>
      </Form>
    </div>
  );
};

export default MedicineForm;
