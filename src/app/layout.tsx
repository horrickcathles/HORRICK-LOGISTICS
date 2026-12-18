import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { getLang } from "@/lib/i18n-server";

export const metadata: Metadata = {
  title: { default: "Horrick Logistics", template: "%s · Horrick Logistics" },
  description: "The operating system for trucking companies: fleet, trips, drivers, costs and profit in one place.",
};

export const viewport: Viewport = {
  themeColor: [
    { color: "#030712" },
  ],
};

// Applies the saved theme before first paint, so there is no light/dark flash.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t!=='light'&&(t==='dark'||t===null||matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
