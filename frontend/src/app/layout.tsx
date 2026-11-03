import type { Metadata } from "next";
import "./globals.css";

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
    <html lang="en" className="dark h-full w-full antialiased">
      <body className="h-full w-full m-0 p-0 flex flex-col bg-[#07070C] text-white font-sans overflow-hidden">
        {children}
      </body>
    </html>
  );
}
