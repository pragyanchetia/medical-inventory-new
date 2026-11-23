"use client";

import React, { useCallback, useEffect, useState } from "react";
import { server } from "@/utils/server";
import { useAuth } from "@/hooks/auth-context";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HardDriveUpload,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";
import { ShopDetails } from "../../../backend/src/shared/types";

type AuthScreen =
  | "select-role"
  | "admin-login"
  | "employer-login"
  | "admin-register"
  | "admin-otp";

const initialRegForm = {
  admId: "",
  owner_name: "",
  shop_name: "",
  gstin: "",
  dl_no: "",
  address: "",
  primary_phone: "",
  alternate_phone: "",
  email: "",
  password: "",
  confirmPassword: "",
};

const Login = () => {
  const { completeAuth } = useAuth();

  const [screen, setScreen] = useState<AuthScreen>("select-role");
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [adminRegistered, setAdminRegistered] = useState<boolean>(false);
  const [dbMissing, setDbMissing] = useState<boolean>(false);
  const [registeredShop, setRegisteredShop] = useState<ShopDetails | null>(
    null
  );

  const [loginId, setLoginId] = useState<string>("");
  const [loginPassword, setLoginPassword] = useState<string>("");
  const [showLoginPassword, setShowLoginPassword] = useState<boolean>(false);

  const [regForm, setRegForm] = useState(initialRegForm);
  const [showRegPassword, setShowRegPassword] = useState<boolean>(false);

  const [registrationSessionId, setRegistrationSessionId] =
    useState<string>("");
  const [maskedPhone, setMaskedPhone] = useState<string>("");
  const [deliveryProvider, setDeliveryProvider] = useState<string>("");
  const [otpLogPath, setOtpLogPath] = useState<string>("");
  const [otpCode, setOtpCode] = useState<string>("");
  const [otpExpiresIn, setOtpExpiresIn] = useState<number>(0);
  const [resendCooldown, setResendCooldown] = useState<number>(0);

  const [file, setFile] = useState<File | null>(null);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");

  const clearFeedback = () => {
    setErrorMsg("");
    setSuccessMsg("");
  };

  const fetchSystemStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await server.get("/userRoute/status");
      setAdminRegistered(Boolean(res.data.adminRegistered));
      setRegisteredShop(res.data.shop || null);
      setDbMissing(false);
    } catch (err: any) {
      if (err?.response?.status === 404) {
        setDbMissing(true);
      }
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSystemStatus();
  }, [fetchSystemStatus]);

  useEffect(() => {
    if (screen !== "admin-otp") return;
    const interval = setInterval(() => {
      setOtpExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [screen]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const switchScreen = (next: AuthScreen) => {
    clearFeedback();
    setLoginId("");
    setLoginPassword("");
    setShowLoginPassword(false);
    setScreen(next);
  };

  const handleLoginSubmit = async (
    e: React.FormEvent,
    role: "admin" | "employer"
  ) => {
    e.preventDefault();
    clearFeedback();
    setIsSubmitting(true);

    try {
      const res = await server.post("/userRoute/login", {
        role,
        loginId: loginId.trim(),
        password: loginPassword,
      });
      setSuccessMsg(res.data.message || "Logged in successfully!");
      completeAuth(res.data.token, res.data.user, res.data.shop || null);
    } catch (error: any) {
      setErrorMsg(
        error?.response?.data?.message ||
          "Unable to sign in. Please verify your credentials."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegFieldChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setRegForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleInitiateRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (regForm.password !== regForm.confirmPassword) {
      setErrorMsg("Password and Confirm Password do not match.");
      return;
    }
    if (regForm.password.length < 6) {
      setErrorMsg("Password must be at least 6 characters long.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await server.post(
        "/userRoute/admin/register/initiate",
        regForm
      );
      setRegistrationSessionId(res.data.registrationSessionId);
      setMaskedPhone(res.data.maskedPhone);
      setDeliveryProvider(res.data.deliveryProvider || "");
      setOtpLogPath(res.data.otpLogPath || "");
      setOtpExpiresIn(res.data.expiresInSeconds || 300);
      setResendCooldown(30);
      setOtpCode("");
      setSuccessMsg(res.data.message);
      setScreen("admin-otp");
    } catch (error: any) {
      setErrorMsg(
        error?.response?.data?.message ||
          "Failed to initiate OTP registration."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!/^\d{6}$/.test(otpCode.trim())) {
      setErrorMsg("Please enter a valid 6-digit numeric OTP.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await server.post("/userRoute/admin/register/verify", {
        registrationSessionId,
        otp: otpCode.trim(),
      });
      setSuccessMsg(res.data.message || "Registration complete!");
      completeAuth(res.data.token, res.data.user, res.data.shop || null);
    } catch (error: any) {
      setErrorMsg(
        error?.response?.data?.message || "OTP verification failed."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isSubmitting) return;
    clearFeedback();
    setIsSubmitting(true);
    try {
      const res = await server.post("/userRoute/admin/register/resend", {
        registrationSessionId,
      });
      setOtpExpiresIn(res.data.expiresInSeconds || 300);
      setResendCooldown(30);
      setDeliveryProvider(res.data.deliveryProvider || deliveryProvider);
      if (res.data.otpLogPath) {
        setOtpLogPath(res.data.otpLogPath);
      }
      setSuccessMsg(res.data.message || "A new OTP has been sent.");
    } catch (error: any) {
      setErrorMsg(error?.response?.data?.message || "Failed to resend OTP.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUploadBackup = async () => {
    clearFeedback();
    if (!file) {
      setErrorMsg("Please select a .db backup file first.");
      return;
    }
    const formData = new FormData();
    formData.append("backup", file);
    setIsSubmitting(true);
    try {
      const response = await server.post(
        "/backupRoute/upload-backup",
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        }
      );
      setSuccessMsg(response.data.message || "Backup restored!");
      setFile(null);
      await fetchSystemStatus();
    } catch (error: any) {
      setErrorMsg(
        error?.response?.data?.message || "Error uploading the backup!"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-200 text-[#193b4f] flex flex-col items-center justify-center p-4 py-8">
      {/* Header */}
      <div className="text-center mb-5">
        <h1 className="text-2xl font-bold uppercase tracking-wide text-[#193b4f]">
          {registeredShop?.shop_name || "Medical Store RMS"}
        </h1>
        {registeredShop?.address && (
          <p className="text-xs text-slate-600 mt-0.5">
            {registeredShop.address}
          </p>
        )}
      </div>

      {/* Feedback Banner */}
      {(errorMsg || successMsg) && (
        <div
          className={`w-full max-w-lg mb-4 px-4 py-2.5 rounded-md text-xs sm:text-sm font-medium border ${
            errorMsg
              ? "bg-red-100 border-red-300 text-red-800"
              : "bg-emerald-100 border-emerald-300 text-emerald-900"
          }`}
        >
          {errorMsg || successMsg}
        </div>
      )}

      {/* STEP 1: SELECT ROLE */}
      {screen === "select-role" && (
        <div className="w-full max-w-lg bg-white border border-slate-300 shadow-md rounded-lg overflow-hidden">
          <div className="bg-[#405D72] text-[#efefef] px-5 py-3.5">
            <h2 className="text-base font-semibold">Login — Select User Role</h2>
          </div>

          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              disabled={statusLoading || dbMissing}
              onClick={() => switchScreen("admin-login")}
              className="text-left p-4 rounded-md bg-slate-50 hover:bg-slate-100 border border-slate-300 hover:border-[#405D72] transition-colors flex flex-col justify-between gap-3 disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded bg-[#405D72] text-[#efefef]">
                  <UserCog className="w-5 h-5" />
                </div>
                {!statusLoading && !adminRegistered && !dbMissing && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                    Register First
                  </span>
                )}
              </div>
              <div>
                <h3 className="text-base font-bold text-[#193b4f]">Admin</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Log in with <strong>admId</strong> &amp; password, or register
                  shop details.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={statusLoading || dbMissing}
              onClick={() => switchScreen("employer-login")}
              className="text-left p-4 rounded-md bg-slate-50 hover:bg-slate-100 border border-slate-300 hover:border-[#405D72] transition-colors flex flex-col justify-between gap-3 disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded bg-[#405D72] text-[#efefef]">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              <div>
                <h3 className="text-base font-bold text-[#193b4f]">Employer</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Log in with your assigned <strong>empId</strong> &amp;
                  password.
                </p>
              </div>
            </button>
          </div>

          {!statusLoading && !adminRegistered && !dbMissing && (
            <div className="px-5 pb-4">
              <div className="p-3 rounded-md bg-amber-50 border border-amber-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="text-xs text-amber-950">
                  No Admin account registered yet. Complete one-time Shop &amp;
                  Admin registration.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    clearFeedback();
                    setScreen("admin-register");
                  }}
                  className="shrink-0"
                >
                  Register Admin
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 2A: ADMIN LOGIN */}
      {screen === "admin-login" && (
        <div className="w-full max-w-sm bg-white border border-slate-300 shadow-md rounded-lg overflow-hidden">
          <div className="bg-[#405D72] text-[#efefef] px-4 py-3 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => switchScreen("select-role")}
              className="p-1 rounded hover:bg-white/15"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h2 className="text-base font-semibold">Admin Login</h2>
          </div>

          <form
            onSubmit={(e) => handleLoginSubmit(e, "admin")}
            className="p-5 space-y-4"
          >
            <div className="space-y-1">
              <label className="text-xs font-semibold block">
                Admin ID (admId)
              </label>
              <Input
                type="text"
                placeholder="Enter admId"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold block">Password</label>
              <div className="relative">
                <Input
                  type={showLoginPassword ? "text" : "password"}
                  placeholder="Enter password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500"
                  tabIndex={-1}
                >
                  {showLoginPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? "Logging in..." : "Log In"}
            </Button>

            {!adminRegistered && (
              <div className="pt-3 border-t border-slate-200 text-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    clearFeedback();
                    setScreen("admin-register");
                  }}
                  className="w-full"
                >
                  Register Shop &amp; Admin (OTP)
                </Button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* STEP 2B: EMPLOYER LOGIN */}
      {screen === "employer-login" && (
        <div className="w-full max-w-sm bg-white border border-slate-300 shadow-md rounded-lg overflow-hidden">
          <div className="bg-[#405D72] text-[#efefef] px-4 py-3 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => switchScreen("select-role")}
              className="p-1 rounded hover:bg-white/15"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h2 className="text-base font-semibold">Employer Login</h2>
          </div>

          <form
            onSubmit={(e) => handleLoginSubmit(e, "employer")}
            className="p-5 space-y-4"
          >
            {!adminRegistered && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-300 text-xs text-amber-900">
                Admin must register the shop and create your{" "}
                <strong>empId</strong> first.
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold block">
                Employer ID (empId)
              </label>
              <Input
                type="text"
                placeholder="Enter empId"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold block">Password</label>
              <div className="relative">
                <Input
                  type={showLoginPassword ? "text" : "password"}
                  placeholder="Enter password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500"
                  tabIndex={-1}
                >
                  {showLoginPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || !adminRegistered}
              className="w-full"
            >
              {isSubmitting ? "Logging in..." : "Log In"}
            </Button>
          </form>
        </div>
      )}

      {/* STEP 3: ADMIN & SHOP REGISTRATION */}
      {screen === "admin-register" && !adminRegistered && (
        <div className="w-full max-w-2xl bg-white border border-slate-300 shadow-md rounded-lg overflow-hidden">
          <div className="bg-[#405D72] text-[#efefef] px-4 py-3 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => switchScreen("admin-login")}
              className="p-1 rounded hover:bg-white/15"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h2 className="text-base font-semibold">
              Register Shop &amp; Admin Account
            </h2>
          </div>

          <form onSubmit={handleInitiateRegistration} className="p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  Shop / Pharmacy Name *
                </label>
                <Input
                  name="shop_name"
                  value={regForm.shop_name}
                  onChange={handleRegFieldChange}
                  placeholder="Enter shop name"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  Shop Owner Name *
                </label>
                <Input
                  name="owner_name"
                  value={regForm.owner_name}
                  onChange={handleRegFieldChange}
                  placeholder="Owner full name"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">GSTIN *</label>
                <Input
                  name="gstin"
                  value={regForm.gstin}
                  onChange={handleRegFieldChange}
                  placeholder="15-character GSTIN"
                  className="uppercase"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  Drug License No. (D.L. No.) *
                </label>
                <Input
                  name="dl_no"
                  value={regForm.dl_no}
                  onChange={handleRegFieldChange}
                  placeholder="Enter D.L. No."
                  className="uppercase"
                  required
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold">Shop Address *</label>
                <Input
                  name="address"
                  value={regForm.address}
                  onChange={handleRegFieldChange}
                  placeholder="Full shop address"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  Owner Mobile No. (for OTP) *
                </label>
                <Input
                  name="primary_phone"
                  type="tel"
                  value={regForm.primary_phone}
                  onChange={handleRegFieldChange}
                  placeholder="10-digit mobile number"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  Alternate Phone (Optional)
                </label>
                <Input
                  name="alternate_phone"
                  type="tel"
                  value={regForm.alternate_phone}
                  onChange={handleRegFieldChange}
                  placeholder="Optional secondary number"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold">
                  Shop Email (Optional)
                </label>
                <Input
                  name="email"
                  type="email"
                  value={regForm.email}
                  onChange={handleRegFieldChange}
                  placeholder="Optional email"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  Admin ID (admId) *
                </label>
                <Input
                  name="admId"
                  value={regForm.admId}
                  onChange={handleRegFieldChange}
                  placeholder="e.g. admin_01"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Password *</label>
                <div className="relative">
                  <Input
                    name="password"
                    type={showRegPassword ? "text" : "password"}
                    value={regForm.password}
                    onChange={handleRegFieldChange}
                    placeholder="Min 6 chars"
                    className="pr-9"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500"
                    tabIndex={-1}
                  >
                    {showRegPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">
                  Confirm Password *
                </label>
                <Input
                  name="confirmPassword"
                  type={showRegPassword ? "text" : "password"}
                  value={regForm.confirmPassword}
                  onChange={handleRegFieldChange}
                  placeholder="Confirm password"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => switchScreen("admin-login")}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                <ShieldCheck className="w-4 h-4 mr-1.5" />
                {isSubmitting ? "Sending OTP..." : "Register & Send OTP"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* STEP 4: OTP VERIFICATION */}
      {screen === "admin-otp" && (
        <div className="w-full max-w-sm bg-white border border-slate-300 shadow-md rounded-lg overflow-hidden">
          <div className="bg-[#405D72] text-[#efefef] px-4 py-3 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                clearFeedback();
                setScreen("admin-register");
              }}
              className="p-1 rounded hover:bg-white/15"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h2 className="text-base font-semibold">Verify Registration OTP</h2>
          </div>

          <form onSubmit={handleVerifyOtp} className="p-5 space-y-4">
            <div className="p-3 rounded bg-slate-100 border border-slate-300 text-xs space-y-1">
              <p>
                Enter the 6-digit OTP sent to{" "}
                <strong className="font-mono">{maskedPhone}</strong>.
              </p>
              <div className="flex items-center justify-between pt-0.5 text-slate-600">
                <span>
                  Admin: <strong>{regForm.admId}</strong>
                </span>
                <span className="font-mono font-semibold">
                  {formatCountdown(otpExpiresIn)}
                </span>
              </div>
            </div>

            {deliveryProvider === "console" && (
              <div className="p-2.5 rounded bg-sky-50 border border-sky-300 text-xs text-sky-950 break-all">
                <strong>Local OTP Mode:</strong> Check{" "}
                <code>{otpLogPath || "logs/latest-otp.txt"}</code> for the
                6-digit OTP.
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>6-Digit OTP</span>
              </label>
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className="text-center tracking-[0.4em] font-mono text-base font-bold"
                required
                autoFocus
              />
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || otpExpiresIn === 0}
              className="w-full"
            >
              <CheckCircle2 className="w-4 h-4 mr-1.5" />
              {isSubmitting ? "Verifying..." : "Verify & Register"}
            </Button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setScreen("admin-register");
                }}
                className="text-slate-600 hover:underline"
              >
                Edit details
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0 || isSubmitting}
                onClick={handleResendOtp}
                className="inline-flex items-center gap-1 font-semibold text-[#405D72] disabled:text-slate-400 hover:underline"
              >
                <RefreshCw className="w-3 h-3" />
                {resendCooldown > 0
                  ? `Resend (${resendCooldown}s)`
                  : "Resend OTP"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RESTORE BACKUP BOX (on initial screen before registration or if DB missing) */}
      {(dbMissing || (!statusLoading && !adminRegistered)) &&
        screen === "select-role" && (
          <div className="w-full max-w-lg mt-4 p-4 bg-white border border-slate-300 shadow-sm rounded-lg">
            <h3 className="text-xs font-bold uppercase text-slate-700 mb-2">
              {dbMissing ? "Database Missing — Restore Backup" : "Get Backup"}
            </h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                type="file"
                accept=".db,.sqlite,.sqlite3"
                onChange={(e) =>
                  setFile(e.target.files ? e.target.files[0] : null)
                }
              />
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={handleUploadBackup}
                className="shrink-0"
              >
                <HardDriveUpload className="w-4 h-4 mr-1.5" />
                Backup
              </Button>
            </div>
          </div>
        )}
    </div>
  );
};

export default Login;
