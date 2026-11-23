import type { Metadata } from "next";
import "./globals.css";
import { cn } from "@/lib/utils";
import { AuthProvider } from "@/hooks/auth-context";
import "react-toastify/dist/ReactToastify.css";

export const metadata: Metadata = {
  title: "Medical Store RMS",
  description: "Pharmacy Inventory Management System App",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={cn("bg-slate-200 text-[#193b4f] min-h-screen")}>
        <AuthProvider>
          <main>{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
