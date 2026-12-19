import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ActionTrack — Meeting Action Tracker",
  description:
    "Convert meeting notes into structured, trackable tasks with ownership, deadlines, and progress history.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F7F6F2] text-[#18221D] antialiased">
        {children}
      </body>
    </html>
  );
}
