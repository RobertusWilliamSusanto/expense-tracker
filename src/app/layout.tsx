import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BetPay",
  description: "Pencatatan pengeluaran pribadi modern dan super cepat, tanpa repot.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
      "max-video-preview": -1,
      "max-image-preview": "none",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} light`}>
      <body className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F17] text-[#111827] dark:text-[#F9FAFB] antialiased selection:bg-gray-200 dark:selection:bg-gray-800">
        <div className="mx-auto max-w-[480px] min-h-screen relative flex flex-col justify-between shadow-2xl shadow-slate-200/50 dark:shadow-none bg-[#F8FAFC] dark:bg-[#0B0F17]">
          {children}
        </div>
      </body>
    </html>
  );
}