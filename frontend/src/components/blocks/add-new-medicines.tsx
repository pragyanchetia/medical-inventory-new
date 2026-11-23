import MedicineForm from "@/components/forms/medicine-form";
import React from "react";

const AddNewMedicines = () => {
  return (
    <div className="max-w-5xl mx-auto p-5 sm:p-6 space-y-4">
      <h1 className="text-xl font-bold text-[#193b4f]">Create Medicine</h1>
      <MedicineForm />
    </div>
  );
};

export default AddNewMedicines;
