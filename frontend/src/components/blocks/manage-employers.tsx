"use client";

import React, { useCallback, useEffect, useState } from "react";
import { server } from "@/utils/server";
import { useAuth } from "@/hooks/auth-context";
import { AuthUser } from "../../../../backend/src/shared/types";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { KeyRound, Pencil, Power, Trash2, UserPlus } from "lucide-react";

const ManageEmployers = () => {
  const { isAdmin, shop, updateShopState } = useAuth();

  const [employers, setEmployers] = useState<AuthUser[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [empForm, setEmpForm] = useState({
    empId: "",
    name: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState<string>("");
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>("");

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editingShop, setEditingShop] = useState<boolean>(false);
  const [shopForm, setShopForm] = useState({
    shop_name: shop?.shop_name || "",
    owner_name: shop?.owner_name || "",
    gstin: shop?.gstin || "",
    dl_no: shop?.dl_no || "",
    address: shop?.address || "",
    primary_phone: shop?.primary_phone || "",
    alternate_phone: shop?.alternate_phone || "",
    email: shop?.email || "",
  });

  const [errorMsg, setErrorMsg] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");

  const showFeedback = (type: "error" | "success", msg: string) => {
    if (type === "error") {
      setErrorMsg(msg);
      setSuccessMsg("");
    } else {
      setSuccessMsg(msg);
      setErrorMsg("");
    }
    setTimeout(() => {
      setErrorMsg("");
      setSuccessMsg("");
    }, 3000);
  };

  useEffect(() => {
    if (shop) {
      setShopForm({
        shop_name: shop.shop_name,
        owner_name: shop.owner_name,
        gstin: shop.gstin,
        dl_no: shop.dl_no,
        address: shop.address,
        primary_phone: shop.primary_phone,
        alternate_phone: shop.alternate_phone || "",
        email: shop.email || "",
      });
    }
  }, [shop]);

  const fetchEmployers = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await server.get("/userRoute/employers");
      setEmployers(res.data || []);
    } catch (err: any) {
      showFeedback(
        "error",
        err?.response?.data?.message || "Failed to load employer accounts."
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      fetchEmployers();
    }
  }, [isAdmin, fetchEmployers]);

  if (!isAdmin) {
    return (
      <div className="p-10 text-center font-semibold text-red-700">
        Access Denied. Admin privileges are required.
      </div>
    );
  }

  const handleCreateEmployer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (empForm.password !== empForm.confirmPassword) {
      showFeedback("error", "Password and Confirm Password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await server.post("/userRoute/employers", empForm);
      showFeedback("success", res.data.message || "Employer created!");
      setEmpForm({
        empId: "",
        name: "",
        phone: "",
        password: "",
        confirmPassword: "",
      });
      await fetchEmployers();
    } catch (err: any) {
      showFeedback(
        "error",
        err?.response?.data?.message || "Failed to create employer."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (emp: AuthUser) => {
    try {
      const res = await server.patch(`/userRoute/employers/${emp.userId}`, {
        isActive: !emp.isActive,
      });
      showFeedback("success", res.data.message || "Status updated.");
      await fetchEmployers();
    } catch (err: any) {
      showFeedback(
        "error",
        err?.response?.data?.message || "Failed to update status."
      );
    }
  };

  const handleResetPassword = async (userId: string) => {
    if (newPassword.length < 6) {
      showFeedback("error", "New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      showFeedback("error", "New passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await server.patch(`/userRoute/employers/${userId}`, {
        password: newPassword,
        confirmPassword: confirmNewPassword,
      });
      showFeedback("success", res.data.message || "Password reset!");
      setResetTargetId(null);
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (err: any) {
      showFeedback(
        "error",
        err?.response?.data?.message || "Failed to reset password."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEmployer = async (userId: string) => {
    setSubmitting(true);
    try {
      const res = await server.delete(`/userRoute/employers/${userId}`);
      showFeedback("success", res.data.message || "Employer deleted.");
      setConfirmDeleteId(null);
      await fetchEmployers();
    } catch (err: any) {
      showFeedback(
        "error",
        err?.response?.data?.message || "Failed to delete employer."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await server.put("/userRoute/shop", shopForm);
      updateShopState(res.data.shop);
      setEditingShop(false);
      showFeedback("success", res.data.message || "Shop profile updated!");
    } catch (err: any) {
      showFeedback(
        "error",
        err?.response?.data?.message || "Failed to update shop details."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#193b4f]">
          Employers &amp; Shop Details
        </h1>
        {(errorMsg || successMsg) && (
          <span
            className={`px-3 py-1 rounded text-xs font-semibold border ${
              errorMsg
                ? "bg-red-100 border-red-300 text-red-800"
                : "bg-emerald-100 border-emerald-300 text-emerald-900"
            }`}
          >
            {errorMsg || successMsg}
          </span>
        )}
      </div>

      {/* Shop Details */}
      <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
        <div className="bg-[#405D72] text-[#efefef] px-4 py-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Shop Details</h2>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setEditingShop((prev) => !prev)}
            className="h-7 text-xs"
          >
            <Pencil className="w-3 h-3 mr-1" />
            {editingShop ? "Cancel" : "Edit"}
          </Button>
        </div>

        {!editingShop ? (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block">Shop Name</span>
              <strong className="text-sm">{shop?.shop_name || "—"}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Owner Name</span>
              <strong className="text-sm">{shop?.owner_name || "—"}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">GSTIN</span>
              <strong className="font-mono text-sm">
                {shop?.gstin || "—"}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">D.L. No.</span>
              <strong className="font-mono text-sm">
                {shop?.dl_no || "—"}
              </strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500 block">Address</span>
              <strong className="text-sm">{shop?.address || "—"}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Contact Numbers</span>
              <strong className="text-sm">
                {shop?.primary_phone || "—"}
                {shop?.alternate_phone ? ` / ${shop.alternate_phone}` : ""}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Email</span>
              <strong className="text-sm">{shop?.email || "—"}</strong>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSaveShop}
            className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5"
          >
            <div>
              <label className="text-xs font-semibold">Shop Name *</label>
              <Input
                value={shopForm.shop_name}
                onChange={(e) =>
                  setShopForm({ ...shopForm, shop_name: e.target.value })
                }
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Owner Name *</label>
              <Input
                value={shopForm.owner_name}
                onChange={(e) =>
                  setShopForm({ ...shopForm, owner_name: e.target.value })
                }
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold">GSTIN *</label>
              <Input
                value={shopForm.gstin}
                onChange={(e) =>
                  setShopForm({ ...shopForm, gstin: e.target.value })
                }
                className="uppercase"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold">D.L. No. *</label>
              <Input
                value={shopForm.dl_no}
                onChange={(e) =>
                  setShopForm({ ...shopForm, dl_no: e.target.value })
                }
                className="uppercase"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Primary Phone *</label>
              <Input
                value={shopForm.primary_phone}
                onChange={(e) =>
                  setShopForm({ ...shopForm, primary_phone: e.target.value })
                }
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Alternate Phone</label>
              <Input
                value={shopForm.alternate_phone}
                onChange={(e) =>
                  setShopForm({
                    ...shopForm,
                    alternate_phone: e.target.value,
                  })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold">Address *</label>
              <Input
                value={shopForm.address}
                onChange={(e) =>
                  setShopForm({ ...shopForm, address: e.target.value })
                }
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Email</label>
              <Input
                type="email"
                value={shopForm.email}
                onChange={(e) =>
                  setShopForm({ ...shopForm, email: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2 md:col-span-3 flex justify-end pt-1">
              <Button type="submit" disabled={submitting}>
                Save Shop Details
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Create Employer */}
      <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
        <div className="bg-[#405D72] text-[#efefef] px-4 py-2.5">
          <h2 className="text-sm font-semibold">
            Add Employer Account (empId)
          </h2>
        </div>

        <form
          onSubmit={handleCreateEmployer}
          className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3.5 items-end"
        >
          <div>
            <label className="text-xs font-semibold block mb-1">
              Employer ID (empId) *
            </label>
            <Input
              placeholder="e.g. emp_01"
              value={empForm.empId}
              onChange={(e) =>
                setEmpForm({ ...empForm, empId: e.target.value })
              }
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">Name</label>
            <Input
              placeholder="Staff name"
              value={empForm.name}
              onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
            />
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">Phone</label>
            <Input
              placeholder="Phone no"
              value={empForm.phone}
              onChange={(e) =>
                setEmpForm({ ...empForm, phone: e.target.value })
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">
              Password *
            </label>
            <Input
              type="password"
              placeholder="Min 6 chars"
              value={empForm.password}
              onChange={(e) =>
                setEmpForm({ ...empForm, password: e.target.value })
              }
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">
              Confirm Password *
            </label>
            <Input
              type="password"
              placeholder="Confirm password"
              value={empForm.confirmPassword}
              onChange={(e) =>
                setEmpForm({ ...empForm, confirmPassword: e.target.value })
              }
              required
            />
          </div>

          <div className="sm:col-span-2 md:col-span-5 flex justify-end">
            <Button type="submit" disabled={submitting}>
              <UserPlus className="w-4 h-4 mr-1.5" />
              {submitting ? "Adding..." : "Add Employer"}
            </Button>
          </div>
        </form>
      </div>

      {/* Employer Table */}
      <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-[#405D72] text-[#efefef] text-xs font-semibold">
                <th className="py-2.5 px-4">Employer ID (empId)</th>
                <th className="py-2.5 px-4">Name</th>
                <th className="py-2.5 px-4">Phone</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {loadingList ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : employers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No employer accounts created yet.
                  </td>
                </tr>
              ) : (
                employers.map((emp) => (
                  <React.Fragment key={emp.userId}>
                    <tr className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-bold">
                        {emp.loginId}
                      </td>
                      <td className="py-2.5 px-4">{emp.name || "—"}</td>
                      <td className="py-2.5 px-4">{emp.phone || "—"}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            emp.isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {emp.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setResetTargetId(
                              resetTargetId === emp.userId ? null : emp.userId
                            )
                          }
                        >
                          <KeyRound className="w-3.5 h-3.5 mr-1" />
                          Password
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleActive(emp)}
                        >
                          <Power className="w-3.5 h-3.5 mr-1" />
                          {emp.isActive ? "Disable" : "Enable"}
                        </Button>
                        {confirmDeleteId === emp.userId ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              onClick={() => handleDeleteEmployer(emp.userId)}
                            >
                              Confirm
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              No
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() => setConfirmDeleteId(emp.userId)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                    {resetTargetId === emp.userId && (
                      <tr className="bg-slate-50">
                        <td colSpan={5} className="p-3">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <span className="text-xs font-semibold">
                              Reset password for {emp.loginId}:
                            </span>
                            <Input
                              type="password"
                              placeholder="New password"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              className="h-8 text-xs w-44"
                            />
                            <Input
                              type="password"
                              placeholder="Confirm password"
                              value={confirmNewPassword}
                              onChange={(e) =>
                                setConfirmNewPassword(e.target.value)
                              }
                              className="h-8 text-xs w-44"
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={submitting}
                              onClick={() => handleResetPassword(emp.userId)}
                            >
                              Save
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ManageEmployers;
