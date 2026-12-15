import type { Metadata, Viewport } from "next";
import { Geist_Mono } from "next/font/google";
import { Roboto } from "next/font/google";
import "./globals.css";

// Roboto is Google's own open-source UI typeface — used across Android,
// Material Design, and nearly every Google product — chosen specifically to
// give this app the "Google-like" typographic feel that was asked for,
// without relying on the proprietary "Google Sans" (only licensed to
// official Google Developer Group event sites, not available for general
// use).
const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SRIT Hostel Outpass System",
  description: "Digital gate-pass management for SRIT hostels",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f5c42",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${roboto.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
