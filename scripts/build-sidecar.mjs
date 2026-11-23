import fs from "fs";
import path from "path";
import { execFileSync, spawnSync } from "child_process";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const backendDir = path.join(rootDir, "backend");
const tauriDir = path.join(rootDir, "src-tauri");
const binariesDir = path.join(tauriDir, "binaries");
const prismaResDir = path.join(tauriDir, "resources", "prisma");

function detectTargetTriple() {
  if (process.env.TAURI_ENV_TARGET_TRIPLE) {
    return process.env.TAURI_ENV_TARGET_TRIPLE.trim();
  }
  try {
    const out = execFileSync("rustc", ["-vV"], { encoding: "utf8" });
    const match = out.match(/^host:\s+(\S+)/m);
    if (match) return match[1];
  } catch {
    // Fallback when rustc is not on current PATH
  }

  if (process.platform === "win32") {
    return process.arch === "arm64"
      ? "aarch64-pc-windows-msvc"
      : "x86_64-pc-windows-msvc";
  }
  if (process.platform === "darwin") {
    return process.arch === "arm64"
      ? "aarch64-apple-darwin"
      : "x86_64-apple-darwin";
  }
  return process.arch === "arm64"
    ? "aarch64-unknown-linux-gnu"
    : "x86_64-unknown-linux-gnu";
}

/**
 * Strips the Windows PE Authenticode certificate table from a copied node.exe
 * binary so `postject` can inject the Node SEA resource without requiring
 * Windows SDK `signtool.exe`.
 */
function stripPeAuthenticodeSignature(exePath) {
  if (process.platform !== "win32") return;
  const buf = fs.readFileSync(exePath);
  if (buf.readUInt16LE(0) !== 0x5a4d) return; // 'MZ'
  const peOffset = buf.readUInt32LE(0x3c);
  if (buf.readUInt32LE(peOffset) !== 0x00004550) return; // 'PE\0\0'

  const optHeaderOffset = peOffset + 24;
  const magic = buf.readUInt16LE(optHeaderOffset);
  const dataDirStart =
    magic === 0x20b
      ? optHeaderOffset + 112 // PE32+ (64-bit)
      : magic === 0x10b
      ? optHeaderOffset + 96 // PE32 (32-bit)
      : -1;

  if (dataDirStart < 0) return;

  // IMAGE_DIRECTORY_ENTRY_SECURITY is index 4 (each entry is 8 bytes)
  const securityDirOffset = dataDirStart + 4 * 8;
  const certOffset = buf.readUInt32LE(securityDirOffset);
  const certSize = buf.readUInt32LE(securityDirOffset + 4);

  if (certOffset > 0 && certSize > 0) {
    buf.writeUInt32LE(0, securityDirOffset);
    buf.writeUInt32LE(0, securityDirOffset + 4);
    const trimmed =
      certOffset + certSize === buf.length ? buf.subarray(0, certOffset) : buf;
    fs.writeFileSync(exePath, trimmed);
    console.log("[sidecar] Stripped PE Authenticode signature from copied node.exe.");
  }
}

async function buildSidecar() {
  const targetTriple = detectTargetTriple();
  const exeExt = process.platform === "win32" ? ".exe" : "";
  const sidecarOutPath = path.join(
    binariesDir,
    `backend-${targetTriple}${exeExt}`
  );

  console.log(`[sidecar] Target triple: ${targetTriple}`);

  fs.mkdirSync(binariesDir, { recursive: true });
  fs.mkdirSync(prismaResDir, { recursive: true });
  fs.mkdirSync(path.join(backendDir, "dist"), { recursive: true });

  // 1. Ensure Prisma Client is generated in backend/
  const prismaCli = path.join(
    backendDir,
    "node_modules",
    "prisma",
    "build",
    "index.js"
  );
  if (fs.existsSync(prismaCli)) {
    console.log("[sidecar] Verifying Prisma Client generation...");
    const genRes = spawnSync(process.execPath, [prismaCli, "generate"], {
      cwd: backendDir,
      stdio: "inherit",
    });
    if (genRes.status !== 0) {
      throw new Error("prisma generate failed");
    }
  }

  // 2. Bundle backend TypeScript + Express + Prisma JS runtime into a single CommonJS file
  console.log("[sidecar] Bundling backend with esbuild...");
  const esbuild = require("esbuild");
  const bundlePath = path.join(backendDir, "dist", "sidecar-bundle.cjs");

  await esbuild.build({
    entryPoints: [path.join(backendDir, "src", "index.ts")],
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    outfile: bundlePath,
    logLevel: "info",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
  });

  // 3. Build Node.js Single Executable Application (SEA) blob
  const seaConfigPath = path.join(backendDir, "dist", "sea-config.json");
  const seaBlobPath = path.join(backendDir, "dist", "sea-prep.blob");
  fs.writeFileSync(
    seaConfigPath,
    JSON.stringify(
      {
        main: bundlePath,
        output: seaBlobPath,
        disableExperimentalSEAWarning: true,
        useCodeCache: false,
      },
      null,
      2
    )
  );

  console.log("[sidecar] Generating Node 22 SEA blob...");
  const seaRes = spawnSync(
    process.execPath,
    ["--experimental-sea-config", seaConfigPath],
    { cwd: backendDir, stdio: "inherit" }
  );
  if (seaRes.status !== 0) {
    throw new Error("Node SEA blob generation failed");
  }

  // 4. Copy host Node binary, strip Windows Authenticode signature, and inject SEA blob
  if (fs.existsSync(sidecarOutPath)) {
    fs.rmSync(sidecarOutPath, { force: true });
  }
  fs.copyFileSync(process.execPath, sidecarOutPath);
  stripPeAuthenticodeSignature(sidecarOutPath);

  const postjectPkgJson = require.resolve("postject/package.json");
  const postjectCli = path.join(
    path.dirname(postjectPkgJson),
    "dist",
    "cli.js"
  );

  const postjectArgs = [
    postjectCli,
    sidecarOutPath,
    "NODE_SEA_BLOB",
    seaBlobPath,
    "--sentinel-fuse",
    "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
  ];
  if (process.platform === "darwin") {
    postjectArgs.push("--macho-segment-name", "NODE_SEA");
  }

  console.log("[sidecar] Injecting SEA blob into sidecar executable...");
  const pjRes = spawnSync(process.execPath, postjectArgs, {
    cwd: rootDir,
    stdio: "inherit",
  });
  if (pjRes.status !== 0) {
    throw new Error("postject SEA injection failed");
  }

  // 5. Stage Prisma query engine native binary + schema.prisma + clean empty template.db
  const generatedPrismaDir = path.join(
    backendDir,
    "node_modules",
    ".prisma",
    "client"
  );
  const engineFiles = fs
    .readdirSync(generatedPrismaDir)
    .filter((f) => f.endsWith(".node"));

  if (engineFiles.length === 0) {
    throw new Error(
      `No Prisma native query engine (.node) found in ${generatedPrismaDir}`
    );
  }

  for (const engineFile of engineFiles) {
    fs.copyFileSync(
      path.join(generatedPrismaDir, engineFile),
      path.join(prismaResDir, engineFile)
    );
    console.log(`[sidecar] Staged Prisma native engine: ${engineFile}`);
  }

  fs.copyFileSync(
    path.join(backendDir, "prisma", "schema.prisma"),
    path.join(prismaResDir, "schema.prisma")
  );

  // Create a clean, empty template.db (zero dev users/data) for fresh customer installations
  const templateDbPath = path.join(prismaResDir, "template.db");
  if (fs.existsSync(templateDbPath)) {
    fs.unlinkSync(templateDbPath);
  }

  const migrationsRoot = path.join(backendDir, "prisma", "migrations");
  const migrationSqlFiles = fs
    .readdirSync(migrationsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((dirName) => path.join(migrationsRoot, dirName, "migration.sql"))
    .filter((sqlPath) => fs.existsSync(sqlPath));

  if (migrationSqlFiles.length === 0) {
    throw new Error(`No migration.sql files found under ${migrationsRoot}`);
  }

  console.log(
    `[sidecar] Creating pristine empty template.db with ${migrationSqlFiles.length} migrations...`
  );
  for (const sqlFile of migrationSqlFiles) {
    const execRes = spawnSync(
      process.execPath,
      [
        prismaCli,
        "db",
        "execute",
        "--url",
        `file:${templateDbPath}`,
        "--file",
        sqlFile,
      ],
      { cwd: backendDir, stdio: "inherit" }
    );
    if (execRes.status !== 0) {
      throw new Error(`Failed to initialize template.db with ${sqlFile}`);
    }
  }

  const sizeMb = (fs.statSync(sidecarOutPath).size / (1024 * 1024)).toFixed(1);
  console.log(
    `[sidecar] Ready: ${sidecarOutPath} (${sizeMb} MB) + clean template.db!`
  );
}

buildSidecar().catch((err) => {
  console.error("[sidecar] Build failed:", err);
  process.exit(1);
});
