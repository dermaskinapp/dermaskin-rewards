import type { Metadata, Viewport } from "next";
import { CAPTURE_INSTALL_SCRIPT } from "@/lib/install-mode";
import { bodyFont, headingFont } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dermaskin Rewards",
  description:
    "Your Dermaskin Clinic loyalty card: collect stamps, get rewards.",
  applicationName: "Dermaskin Rewards",
  appleWebApp: { capable: true, title: "Dermaskin", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#003F5E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-GB"
      className={`${headingFont.variable} ${bodyFont.variable} h-full antialiased`}
    >
      <head>
        {/* Catch the phone's "install app" offer as soon as the page opens. */}
        <script dangerouslySetInnerHTML={{ __html: CAPTURE_INSTALL_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
