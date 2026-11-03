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
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-obsidian text-white font-sans">
        {children}
      </body>
    </html>
  );
}
