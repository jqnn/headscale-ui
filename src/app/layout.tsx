import "~/styles/globals.css";

import { type Metadata, type Viewport } from "next";
import { IBM_Plex_Mono, Schibsted_Grotesk } from "next/font/google";

import { Providers } from "~/components/app/providers";

export const metadata: Metadata = {
  title: { default: "Headscale", template: "%s | Headscale" },
  description: "Oberfläche für Headscale",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#17141c" },
  ],
};

const sans = Schibsted_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-schibsted",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
});

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="de"
      className={`${sans.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
