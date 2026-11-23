"use client";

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
import React, { useState } from "react";
import { server } from "@/utils/server";

const formSchema = z.object({
  vendorMasterId: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  vendor_name: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  address: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  phone_no: z
    .string({ required_error: "This field is required!" })
    .trim()
    .refine(
      (val) => {
        const digits = val.replace(/\D/g, "");
        return digits.length >= 10 && digits.length <= 15;
      },
      { message: "Enter a valid 10-15 digit phone number!" }
    ),
  dl_no: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
  gstin: z
    .string({ required_error: "This field is required!" })
    .trim()
    .min(1, { message: "This field is Required!" }),
});

const defaultValues = {
  vendorMasterId: "",
  vendor_name: "",
  address: "",
  phone_no: "",
  dl_no: "",
  gstin: "",
};

const VendorForm = () => {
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
      const res = await server.post(`/vendorRoute/add-vendor`, values);
      alertWindow(res.data?.message || "Vendor added successfully!", false);
      if (res.status === 201) {
        form.reset(defaultValues);
      }
    } catch (error: any) {
      alertWindow(
        error?.response?.data?.message || "Failed to add wholesaler",
        true
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const formField = [
    {
      name: "vendorMasterId",
      type: "text",
      Label: "Wholesaler Id",
      ph: "Enter wholesaler Id",
    },
    {
      name: "vendor_name",
      type: "text",
      Label: "Wholesaler Name",
      ph: "Enter wholesaler Name",
    },
    {
      name: "address",
      type: "text",
      Label: "Address",
      ph: "Enter wholesaler Address",
    },
    {
      name: "phone_no",
      type: "tel",
      Label: "Phone Number",
      ph: "Enter 10-digit Phone Number",
    },
    {
      name: "dl_no",
      type: "text",
      Label: "D.L. No.",
      ph: "Enter wholesaler D.L. No.",
    },
    {
      name: "gstin",
      type: "text",
      Label: "GSTIN",
      ph: "Enter wholesaler GSTIN",
    },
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            {isSubmitting ? "Submitting..." : "Add Vendor"}
          </Button>
        </form>
      </Form>
    </div>
  );
};

export default VendorForm;
