import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RAAHAT SWARM — Autonomous Emergency Response & Supply Chain Logistics",
  description:
    "A swarm of AI agents that gets relief where it's needed, by the safest route.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#07090c] text-[#e6edf3]">
        {children}
      </body>
    </html>
  );
}
