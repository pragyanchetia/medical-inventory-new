import React, { useEffect, useState } from "react";
import TextField from "@mui/material/TextField";
import Autocomplete from "@mui/material/Autocomplete";
import { selectedVendorArgsProps } from "./vendor-selector";
import { VendorMasterType } from "../../../backend/src/shared/types";
import { server } from "@/utils/server";

interface selectedVendorProp {
  getThatVendor: ({
    vendorId,
    vendor_name,
    address,
    phone_no,
    dl_no,
    gstin,
  }: selectedVendorArgsProps) => void;
}

const VendorList = ({ getThatVendor }: selectedVendorProp) => {
  const [vendors, setVendors] = useState<VendorMasterType[]>([]);

  useEffect(() => {
    const getVendors = async () => {
      try {
        const response = await server.get("/vendorRoute/get-vendor");
        setVendors(response.data);
      } catch (error) {
        console.log("Error Fetching Vendors...", error);
      }
    };
    getVendors();
  }, []);

  const options = vendors.map((obj) => obj.vendor_name);

  const handleChange = (value: string | null) => {
    const vendor = vendors.find((v) => v.vendor_name === value);
    getThatVendor({
      vendorId: vendor?.vendorMasterId || "",
      vendor_name: vendor?.vendor_name || "",
      address: vendor?.address || "",
      phone_no: vendor?.phone_no ? String(vendor.phone_no) : "",
      dl_no: vendor?.dl_no || "",
      gstin: vendor?.gstin || "",
    });
  };

  return (
    <div className="w-full max-w-xs">
      <Autocomplete
        onChange={(_event: any, newValue: string | null) => {
          handleChange(newValue);
        }}
        id="vendor-autocomplete"
        options={options}
        sx={{
          width: "100%",
          "& .MuiOutlinedInput-root": {
            borderRadius: "6px",
            backgroundColor: "#ffffff",
            fontSize: "13px",
            "& fieldset": { borderColor: "#cbd5e1" },
            "&:hover fieldset": { borderColor: "#405D72" },
            "&.Mui-focused fieldset": { borderColor: "#405D72" },
          },
        }}
        renderInput={(params) => (
          <TextField {...params} size="small" label="Select wholesaler" />
        )}
      />
    </div>
  );
};

export default VendorList;
