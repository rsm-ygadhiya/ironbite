import type { Metadata, Viewport } from "next";
import { Inter, Archivo_Black } from "next/font/google";
import "./globals.css";
import { BRAND } from "@/lib/brand";

const body = Inter({ variable: "--font-body", subsets: ["latin"] });
const display = Archivo_Black({ variable: "--font-headline", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: BRAND.name,
  description: BRAND.description,
  appleWebApp: { capable: true, title: BRAND.name, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: BRAND.bg,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="mx-auto min-h-full w-full max-w-md">{children}</div>
      </body>
    </html>
  );
}
