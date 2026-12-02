import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "NapkinLive — Sketch to Simulation",
  description:
    "Transform hand-drawn architecture sketches into live interactive simulations powered by 6 Meta AI models.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} h-full w-full antialiased`}>
      <body className="h-full w-full m-0 p-0 flex flex-col bg-app text-ink font-sans overflow-hidden">
        {children}
      </body>
    </html>
  );
}
