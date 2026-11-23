"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Navbar from "@/components/navbar";
import Loader from "@/components/loader";
import Login from "@/components/login";
import { useAuth } from "@/hooks/auth-context";
import { componentType } from "../../../backend/src/shared/types";

const CreateInvoice = dynamic(
  () => import("../components/blocks/create-invoice"),
  { loading: () => <Loader /> }
);
const CreateMemo = dynamic(() => import("@/components/blocks/add-new-memo"), {
  loading: () => <Loader />,
});
const AddNewMedicines = dynamic(
  () => import("@/components/blocks/add-new-medicines"),
  { loading: () => <Loader /> }
);
const AddVendor = dynamic(() => import("@/components/blocks/add-vendor"), {
  loading: () => <Loader />,
});
const DataTables = dynamic(() => import("../components/blocks/tables"), {
  loading: () => <Loader />,
});
const BackupSettings = dynamic(
  () => import("@/components/blocks/backup-settings"),
  { loading: () => <Loader /> }
);
const ManageEmployers = dynamic(
  () => import("@/components/blocks/manage-employers"),
  { loading: () => <Loader /> }
);

const ADMIN_ONLY_VIEWS = new Set<string>([
  componentType.backup,
  componentType.employers,
]);

export default function Home() {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();

  const [formComponent, setFormComponent] = useState<string>(
    componentType.invoiceForm
  );

  const handleComponentChange = (newComponent: string) => {
    if (!isAdmin && ADMIN_ONLY_VIEWS.has(newComponent)) {
      return;
    }
    sessionStorage.setItem("navComponentState", newComponent);
    setFormComponent(newComponent);
  };

  useEffect(() => {
    const savedComponent = sessionStorage.getItem("navComponentState");
    const validViews = new Set<string>(Object.values(componentType));
    if (
      savedComponent &&
      validViews.has(savedComponent) &&
      (isAdmin || !ADMIN_ONLY_VIEWS.has(savedComponent))
    ) {
      setFormComponent(savedComponent);
    } else {
      setFormComponent(componentType.invoiceForm);
    }
  }, [isAdmin]);

  if (isLoading) {
    return <Loader />;
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-200">
      <Navbar
        formComponent={formComponent}
        handleComponentChange={handleComponentChange}
      />

      <div className="flex-1">
        {formComponent === componentType.invoiceForm ? (
          <CreateInvoice />
        ) : formComponent === componentType.memoForm ? (
          <CreateMemo />
        ) : formComponent === componentType.medicineForm ? (
          <AddNewMedicines />
        ) : formComponent === componentType.vendorForm ? (
          <AddVendor />
        ) : formComponent === componentType.tables ? (
          <DataTables />
        ) : isAdmin && formComponent === componentType.employers ? (
          <ManageEmployers />
        ) : isAdmin && formComponent === componentType.backup ? (
          <BackupSettings />
        ) : (
          <CreateInvoice />
        )}
      </div>
    </div>
  );
}
