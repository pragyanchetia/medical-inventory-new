import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const icoPath = path.join(rootDir, "logo", "logo.ico");
const iconsDir = path.join(rootDir, "src-tauri", "icons");

fs.mkdirSync(iconsDir, { recursive: true });

if (!fs.existsSync(icoPath)) {
  throw new Error(`Logo file not found at ${icoPath}`);
}

const icoBuf = fs.readFileSync(icoPath);
const count = icoBuf.readUInt16LE(4);

let extractedPng = null;
for (let i = 0; i < count; i++) {
  const entryOffset = 6 + i * 16;
  const byteSize = icoBuf.readUInt32LE(entryOffset + 8);
  const imgOffset = icoBuf.readUInt32LE(entryOffset + 12);
  if (icoBuf.readUInt32BE(imgOffset) === 0x89504e47) {
    extractedPng = icoBuf.subarray(imgOffset, imgOffset + byteSize);
    break;
  }
}

if (!extractedPng) {
  throw new Error("No embedded 32-bit PNG frame found inside logo/logo.ico");
}

const sourcePngPath = path.join(iconsDir, "icon.png");
fs.writeFileSync(sourcePngPath, extractedPng);

// Attempt full multi-resolution generation via `@tauri-apps/cli icon` if installed
const tauriCliJs = path.join(
  rootDir,
  "node_modules",
  "@tauri-apps",
  "cli",
  "tauri.js"
);

if (fs.existsSync(tauriCliJs)) {
  const res = spawnSync(
    process.execPath,
    [tauriCliJs, "icon", sourcePngPath, "--output", iconsDir],
    { cwd: rootDir, stdio: "inherit" }
  );
  if (res.status === 0) {
    console.log("[icons] Generated full Tauri icon set via @tauri-apps/cli.");
  }
}

// Always preserve original 32-bit multi-frame logo.ico and ensure required PNG filenames exist
fs.copyFileSync(icoPath, path.join(iconsDir, "icon.ico"));
for (const name of ["32x32.png", "128x128.png", "128x128@2x.png"]) {
  const target = path.join(iconsDir, name);
  if (!fs.existsSync(target)) {
    fs.copyFileSync(sourcePngPath, target);
  }
}

console.log("[icons] Tauri icons ready in src-tauri/icons/.");
