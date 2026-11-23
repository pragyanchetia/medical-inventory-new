"use client";

import React, { useEffect, useState } from "react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "./ui/input";
import { UseFormReturn } from "react-hook-form";
import VendorList from "./select-vendor";

export interface selectedVendorArgsProps {
  vendorId: string;
  vendor_name: string;
  address: string;
  phone_no: string;
  dl_no: string;
  gstin: string;
}

interface GetVendorProp {
  handleVendor: (
    vendorId: string | undefined,
    vendorName: string | undefined,
    vendorAdd: string | undefined,
    vendorPh: string | undefined,
    vendorDlno: string | undefined,
    vendorGstin: string | undefined
  ) => void;
  form: UseFormReturn<{
    invoiceNo: string;
    invoiceDate: string;
  }>;
}

const VendorSelector: React.FC<GetVendorProp> = ({ handleVendor, form }) => {
  const [selectedVendor, setSelectedVendor] =
    useState<selectedVendorArgsProps>();

  const formField = [
    {
      name: "vendorId",
      Label: "Wholesaler Id",
      ph: "Wholesaler id",
      value: selectedVendor?.vendorId || "",
    },
    {
      name: "vendorName",
      Label: "Wholesaler Name",
      ph: "Wholesaler name",
      value: selectedVendor?.vendor_name || "",
    },
    {
      name: "address",
      Label: "Address",
      ph: "Wholesaler address",
      value: selectedVendor?.address || "",
    },
    {
      name: "phone_no",
      Label: "Phone Number",
      ph: "Phone no",
      value: selectedVendor?.phone_no || "",
    },
    {
      name: "dlno",
      Label: "D.L. No.",
      ph: "D.L. No.",
      value: selectedVendor?.dl_no || "",
    },
    {
      name: "gstin",
      Label: "GSTIN",
      ph: "GSTIN",
      value: selectedVendor?.gstin || "",
    },
    {
      name: "invoiceNo",
      Label: "Invoice No",
      ph: "Enter Invoice No",
      type: "text",
    },
    {
      name: "invoiceDate",
      Label: "Entry Date",
      ph: "Enter Date of Entry",
      type: "date",
    },
  ];

  const getThatVendor = ({
    vendorId,
    vendor_name,
    address,
    phone_no,
    dl_no,
    gstin,
  }: selectedVendorArgsProps): void => {
    setSelectedVendor({
      vendorId,
      vendor_name,
      address,
      phone_no,
      dl_no,
      gstin,
    });
  };

  useEffect(() => {
    handleVendor(
      selectedVendor?.vendorId,
      selectedVendor?.vendor_name,
      selectedVendor?.address,
      selectedVendor?.phone_no,
      selectedVendor?.dl_no,
      selectedVendor?.gstin
    );
  }, [selectedVendor, handleVendor]);

  return (
    <div className="bg-white border border-slate-300 rounded-lg p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <h2 className="font-semibold text-base text-[#193b4f]">
          Wholesaler Details
        </h2>
        <VendorList getThatVendor={getThatVendor} />
      </div>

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
                  {fld.name === "invoiceDate" || fld.name === "invoiceNo" ? (
                    <Input
                      placeholder={fld.ph}
                      {...field}
                      type={fld.type}
                    />
                  ) : (
                    <Input
                      placeholder={fld.ph}
                      value={fld.value}
                      readOnly
                      disabled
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
  );
};

export default VendorSelector;
