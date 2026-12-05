"use client";

import React, { useEffect, useState } from "react";
import Checkbox from "@mui/material/Checkbox";
import TextField from "@mui/material/TextField";
import Autocomplete from "@mui/material/Autocomplete";
import { CheckSquare, Square } from "lucide-react";
import { server } from "@/utils/server";
import { GetMedicines } from "../../../backend/src/shared/types";
import useLoading from "@/hooks/loader.hook";

const icon = <Square className="w-4 h-4 text-slate-500" />;
const checkedIcon = <CheckSquare className="w-4 h-4 text-[#405D72]" />;

interface selectedMedicineProp {
  selectedMedicines: GetMedicines[];
  handleSelectedMedicines: (newSelectedMedicine: GetMedicines[]) => void;
  stockOnly: boolean;
}

const MedicineListStocked = ({
  selectedMedicines,
  handleSelectedMedicines,
  stockOnly,
}: selectedMedicineProp) => {
  const [medicines, setMedicines] = useState<GetMedicines[]>([]);
  const isLoading = useLoading();

  useEffect(() => {
    const getMedicines = async () => {
      try {
        const stockOnlyRoute = stockOnly
          ? "/tableRoute/get-stocked-med"
          : "/tableRoute/get-all-med";
        const response = await server.get(stockOnlyRoute);
        setMedicines(response.data);
      } catch (error) {
        console.log("Error Fetching Medicines", error);
      }
    };
    getMedicines();
  }, [stockOnly]);

  const defaultMedicines = medicines.filter((med) =>
    selectedMedicines?.some((selectedMed) => selectedMed.batchId === med.batchId)
  );

  if (isLoading) {
    return <p className="text-sm text-slate-600">Loading medicines...</p>;
  }

  return (
    <div className="w-full max-w-xl">
      <Autocomplete
        multiple
        id="medicine-batch-selector"
        options={medicines}
        value={defaultMedicines}
        disableCloseOnSelect
        isOptionEqualToValue={(opt, val) => opt.batchId === val.batchId}
        getOptionLabel={(option) =>
          `${option?.batchToMedicine?.medicine_name || ""} (${option.batchNo})`
        }
        onChange={(_event: any, newValue: GetMedicines[]) => {
          handleSelectedMedicines(newValue);
        }}
        renderOption={(props, option, { selected }) => {
          const { key, ...optionProps } = props;
          return (
            <li
              key={key}
              {...optionProps}
              className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-slate-100 cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Checkbox
                  icon={icon}
                  checkedIcon={checkedIcon}
                  style={{ padding: 4 }}
                  checked={selected}
                />
                <span className="font-medium text-[#193b4f]">
                  {option.batchToMedicine?.medicine_name}
                </span>
              </div>
              <span className="font-mono text-slate-600 ml-3">
                {option.batchNo} (Qty: {option.quantity})
              </span>
            </li>
          );
        }}
        sx={{
          width: "100%",
          "& .MuiOutlinedInput-root": {
            borderRadius: "6px",
            backgroundColor: "#ffffff",
            fontSize: "13px",
            padding: "3px 8px",
            "& fieldset": { borderColor: "#cbd5e1" },
            "&:hover fieldset": { borderColor: "#405D72" },
            "&.Mui-focused fieldset": { borderColor: "#405D72" },
          },
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            size="small"
            label="Select Medicines"
            placeholder="Search medicines..."
          />
        )}
      />
    </div>
  );
};

export default MedicineListStocked;
