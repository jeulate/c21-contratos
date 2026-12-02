import type { Metadata } from "next";
import "@fontsource-variable/outfit";
import "flatpickr/dist/flatpickr.min.css";
import "./globals.css";

export const metadata: Metadata = { title: "Contratos · Century 21", description: "Registro de contratos inmobiliarios" };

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
