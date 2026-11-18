import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "@/components/providers";
import { NativeBridge } from "@/components/app/native-bridge";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "Bovue · AI 旅行规划",
  applicationName: "Bovue",
  description: "输入目的地与偏好，让 AI 为你生成三套差异化行程方案",
};

// viewport-fit=cover 让 iOS / Capacitor WebView 正确返回安全区 inset
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className={`${geistSans.variable} font-[family-name:var(--font-geist-sans)] antialiased`}>
        <Providers>
          {children}
          <NativeBridge />
        </Providers>
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
