import { LoaderCircle } from "lucide-react";
import React from "react";

const Loader = () => {
  return (
    <div className="flex items-center justify-center min-h-[50vh] text-[#405D72]">
      <LoaderCircle width={36} height={36} className="animate-spin" />
    </div>
  );
};

export default Loader;
