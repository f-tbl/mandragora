import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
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
      className={`${spaceGrotesk.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="paper flex min-h-full flex-col">{children}</body>
    </html>
  );
}
