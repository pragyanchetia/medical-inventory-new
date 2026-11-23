/** @type {import('next').NextConfig} */
const isDesktopExport = process.env.DESKTOP_BUILD === "true";

const nextConfig = {
  ...(isDesktopExport
    ? {
        output: "export",
        images: { unoptimized: true },
      }
    : {}),
  experimental: {
    optimizePackageImports: ["lucide-react", "@mui/material"],
  },
  webpack: (config) => {
    config.output = config.output || {};
    config.output.chunkLoadTimeout = 180000;
    return config;
  },
};

export default nextConfig;
