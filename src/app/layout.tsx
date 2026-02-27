import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

import Navigation from "@/components/Navigation";
import { ToastProvider } from "@/components/Toast";
import { ConfirmProvider } from "@/components/ConfirmModal";

export const metadata: Metadata = {
  title: "GeoGuesser",
  description: "Tebak lokasi di seluruh dunia",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} bg-black text-white antialiased`}>
        <ConfirmProvider>
          <ToastProvider>
            <Navigation />
            {children}
          </ToastProvider>
        </ConfirmProvider>
      </body>
    </html>
  );
}
