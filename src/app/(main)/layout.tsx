import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { TimezoneSync } from "@/components/timezone-sync";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "../globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Chatmeo — chatbots your customers actually talk to",
  description:
    "Chatmeo is a visual chatbot builder. Design a flow, add AI, put it on your site, and step in from one inbox when a customer needs a human.",
  manifest: "/chatmeo.webmanifest",
  icons: { apple: "/icons/app/180" },
  appleWebApp: { capable: true, title: "Chatmeo", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
    { media: "(prefers-color-scheme: light)", color: "#f6f6f7" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // data-theme is set by THEME_INIT_SCRIPT before React hydrates, hence suppressHydrationWarning.
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-bg text-text antialiased">
        <TimezoneSync />
        {children}
      </body>
    </html>
  );
}
