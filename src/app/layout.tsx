import type { Metadata } from "next";
import "./globals.css";
import { OfficeProvider } from "@/components/OfficeProvider";

export const metadata: Metadata = {
  title: "Pixel Office",
  description: "Watch your AI agents at work",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#181622] text-white min-h-screen">
        <OfficeProvider>{children}</OfficeProvider>
      </body>
    </html>
  );
}
