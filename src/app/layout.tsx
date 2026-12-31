import type { Metadata } from "next";
import { connection } from "next/server";
import "@fontsource-variable/inter";
import "./globals.css";
import "./body.css";
import "./motion.css";

export const metadata: Metadata = {
  title: "ORDO — Today",
  manifest: "/manifest.json",
  description: "Organize your day, track your habits and follow your progress.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en" dir="ltr">
      <head>
        <link rel="preload" href="/volcano.webp" as="image" />
        <link rel="preload" href="/anatomy.webp" as="image" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
