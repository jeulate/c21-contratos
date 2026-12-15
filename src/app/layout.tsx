import type { Metadata } from "next";
import "@fontsource-variable/outfit";
import "flatpickr/dist/flatpickr.min.css";
import "./globals.css";

import { DEFAULT_SITE_SEO_SETTINGS, getSiteSeoSettings } from "@/lib/site-seo";

export async function generateMetadata(): Promise<Metadata> {
  let settings = DEFAULT_SITE_SEO_SETTINGS;
  try {
    settings = await getSiteSeoSettings();
  } catch (error) {
    console.error("No se pudo cargar la configuración SEO; se usarán valores predeterminados.", error);
  }

  const image = settings.imageUrl ? [{ url: settings.imageUrl, width: 1200, height: 630, alt: settings.title }] : undefined;
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const siteUrl =
    configuredSiteUrl ||
    (process.env.VERCEL_ENV === "production"
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "c21-contratos.vercel.app"}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "https://c21-contratos.vercel.app");

  return {
    metadataBase: new URL(siteUrl),
    applicationName: "Bumlex",
    title: settings.title,
    description: settings.description,
    openGraph: {
      type: "website",
      locale: "es_BO",
      siteName: "Bumlex",
      title: settings.title,
      description: settings.description,
      ...(image ? { images: image } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: settings.title,
      description: settings.description,
      ...(image ? { images: image.map((item) => item.url) } : {}),
    },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const t=localStorage.getItem("c21-theme");const d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch{}`,
          }}
        />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}
