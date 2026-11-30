import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Sidebar from "@/components/Sidebar";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ShrinkShield",
  description: "Live cart weight checks at the exit lanes",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-slate-50 text-slate-900 antialiased`}>
        <Navbar />
        <Sidebar />
        <main className="min-h-screen pt-14 md:pl-56 bg-slate-50">
          <div className="mx-auto max-w-7xl p-4 md:p-6">{children}</div>
        </main>
      </body> 
    </html>
  );
}