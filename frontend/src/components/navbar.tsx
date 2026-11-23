"use client";

import React from "react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogOut, ShieldCheck, User } from "lucide-react";
import { componentType } from "../../../backend/src/shared/types";
import { useAuth } from "@/hooks/auth-context";

interface NavbarProps {
  formComponent: string;
  handleComponentChange: (formComponent: string) => void;
}

const Navbar = ({ formComponent, handleComponentChange }: NavbarProps) => {
  const { user, shop, isAdmin, logout } = useAuth();

  const components = [
    { header: "Invoice", type: componentType.invoiceForm, adminOnly: false },
    { header: "Memo", type: componentType.memoForm, adminOnly: false },
    { header: "Add Vendor", type: componentType.vendorForm, adminOnly: false },
    {
      header: "Add Medicine",
      type: componentType.medicineForm,
      adminOnly: false,
    },
    { header: "Tables", type: componentType.tables, adminOnly: false },
    { header: "Employers", type: componentType.employers, adminOnly: true },
    { header: "Backup", type: componentType.backup, adminOnly: true },
  ].filter((item) => !item.adminOnly || isAdmin);

  return (
    <header className="sticky top-0 z-40 w-full bg-[#405D72] text-[#efefef] shadow-md px-5 h-14 flex items-center justify-between gap-4 no-print">
      <div className="flex items-center gap-2.5 min-w-0">
        <p className="uppercase text-base sm:text-lg font-bold tracking-wide text-[#efefef] truncate">
          {shop?.shop_name || "Medical Store RMS"}
        </p>
        <span
          className={cn(
            "text-[10px] uppercase font-bold px-2 py-0.5 rounded shrink-0",
            isAdmin
              ? "bg-amber-300 text-[#193b4f]"
              : "bg-teal-200 text-[#193b4f]"
          )}
        >
          {isAdmin ? "Admin" : "Employer"}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
        {components.map((com) => {
          const active = formComponent === com.type;
          return (
            <button
              key={com.type}
              type="button"
              onClick={() => handleComponentChange(com.type)}
              className={cn(
                "px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "bg-white/15 text-emerald-300 font-semibold"
                  : "text-[#efefef] hover:bg-white/10 hover:text-emerald-300"
              )}
            >
              {com.header}
            </button>
          );
        })}

        <DropdownMenu>
          <DropdownMenuTrigger className="ml-2 outline-none shrink-0">
            <div className="w-8 h-8 rounded-full bg-[#efefef] text-[#193b4f] hover:bg-emerald-400 hover:text-[#193b4f] flex items-center justify-center transition-colors">
              <User className="w-4 h-4" />
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="mt-1.5 bg-white border border-slate-300 text-[#193b4f] min-w-52 shadow-lg rounded-md"
          >
            <DropdownMenuLabel className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#405D72]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isAdmin ? "Admin (admId)" : "Employer (empId)"}</span>
              </div>
              <p className="font-mono text-sm font-semibold">{user?.loginId}</p>
              {user?.name && (
                <p className="text-xs font-normal text-slate-600">
                  {user.name}
                </p>
              )}
            </DropdownMenuLabel>
            {shop && (
              <>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5 text-[11px] text-slate-600 space-y-0.5">
                  <p>GSTIN: {shop.gstin}</p>
                  <p>D.L. No: {shop.dl_no}</p>
                </div>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={logout}
              className="text-red-600 font-semibold cursor-pointer focus:bg-red-50 focus:text-red-700"
            >
              <LogOut className="w-4 h-4 mr-1.5" /> Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};

export default Navbar;
