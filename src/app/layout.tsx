import type { Metadata, Viewport } from "next";
import { Inter, Archivo_Black } from "next/font/google";
import "./globals.css";

const body = Inter({ variable: "--font-body", subsets: ["latin"] });
const display = Archivo_Black({ variable: "--font-headline", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "Ironbite",
  description: "Food and gym log that keeps you honest.",
  appleWebApp: { capable: true, title: "Ironbite", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b0d0c",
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
