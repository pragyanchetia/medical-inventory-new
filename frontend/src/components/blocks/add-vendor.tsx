import VendorForm from "@/components/forms/vendor-form";
import React from "react";

const AddVendor = () => {
  return (
    <div className="max-w-4xl mx-auto p-5 sm:p-6 space-y-4">
      <h1 className="text-xl font-bold text-[#193b4f]">Create Wholesaler</h1>
      <VendorForm />
    </div>
  );
};

export default AddVendor;
