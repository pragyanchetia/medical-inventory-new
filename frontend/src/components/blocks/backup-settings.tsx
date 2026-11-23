"use client";

import React, { useState } from "react";
import { Button } from "../ui/button";
import { HardDriveDownload, HardDriveUpload } from "lucide-react";
import { server } from "@/utils/server";
import { Input } from "../ui/input";

const BackupSettings = () => {
  const [alertMessage, setAlertMessage] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const alertWindow = (message: string) => {
    setAlertMessage(message);
    setTimeout(() => setAlertMessage(""), 2600);
  };

  const handleDownloadBackup = async () => {
    setBusy(true);
    try {
      const response = await server({
        url: "/backupRoute/download-backup-data",
        method: "GET",
        responseType: "blob",
      });

      const blob = new Blob([response.data], { type: response.data.type });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "backup-data.db";
      a.click();
      window.URL.revokeObjectURL(url);

      alertWindow("Downloaded successfully!");
    } catch (error: any) {
      alertWindow("Error while backing up!");
      console.error(error);
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFile(e.target.files[0]);
    }
  };

  const handleUploadBackup = async () => {
    if (!file) {
      alertWindow("Please select a file first!");
      return;
    }

    const formData = new FormData();
    formData.append("backup", file);
    setBusy(true);

    try {
      const response = await server.post(
        "/backupRoute/upload-backup",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );
      alertWindow(response.data.message);
      setFile(null);
    } catch (error: any) {
      alertWindow(
        error?.response?.data?.message || "Error Uploading The Backup!"
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#193b4f]">Database Backup</h1>
        {alertMessage && (
          <span className="px-3 py-1 rounded bg-amber-100 border border-amber-300 text-xs font-semibold text-amber-900">
            {alertMessage}
          </span>
        )}
      </div>

      <div className="bg-white border border-slate-300 rounded-lg p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-[#193b4f]">Download Backup</h2>
        <p className="text-xs text-slate-600">
          Download a copy of the local SQLite database (<code>.db</code>).
        </p>
        <Button
          type="button"
          disabled={busy}
          onClick={handleDownloadBackup}
        >
          <HardDriveDownload className="w-4 h-4 mr-1.5" />
          Download
        </Button>
      </div>

      <div className="bg-white border border-slate-300 rounded-lg p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-[#193b4f]">Upload Backup</h2>
        <p className="text-xs text-slate-600">
          Select a saved <code>.db</code> backup file to restore.
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <Input
            type="file"
            accept=".db,.sqlite,.sqlite3"
            onChange={handleFileChange}
          />
          <Button
            type="button"
            disabled={busy}
            onClick={handleUploadBackup}
            className="shrink-0"
          >
            <HardDriveUpload className="w-4 h-4 mr-1.5" />
            Restore Backup
          </Button>
        </div>
      </div>
    </div>
  );
};

export default BackupSettings;
