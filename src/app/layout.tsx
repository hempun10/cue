import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cue — Live Visual Heads-Up Display",
  description:
    "Hands-free floating Heads-Up Display that listens to your conversation, suggests quick questions, and answers with live interactive charts and visuals via OpenUI.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
        {children}
      </body>
    </html>
  );
}
