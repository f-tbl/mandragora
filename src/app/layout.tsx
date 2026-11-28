import type { Metadata, Viewport } from "next";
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

export const metadata: Metadata = {
  title: { default: "Mandrágora", template: "%s · Mandrágora" },
  description:
    "Diagnóstico de enfermedades, plagas y carencias en cultivos a partir de fotos.",
  applicationName: "Mandrágora",
  appleWebApp: {
    capable: true,
    title: "Mandrágora",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#14261A",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
