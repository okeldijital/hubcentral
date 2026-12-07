import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";
import { siteMetadata } from "@/lib/siteMetadata";
import { baseUrl, baseOpenGraph } from "@/lib/seo";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { ReadingProgress } from "@/components/ReadingProgress";
import { ConsentProvider } from "@/components/consent/ConsentProvider";
import { CMP_SCRIPT_URL, CONSENT_BOOTSTRAP_SCRIPT } from "@/lib/consent";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: siteMetadata.title.default,
  description: siteMetadata.description,
  // No url / canonical here: they would be inherited by every route.
  // Each page sets its own via absoluteUrl() in src/lib/seo.ts.
  openGraph: baseOpenGraph,
  twitter: {
    card: "summary_large_image",
    title: siteMetadata.title.default,
    description: siteMetadata.description,
    siteId: siteMetadata.twitterHandle,
  },
};

const schemaData = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Hub Central",
  url: baseUrl,
  description: "Practical AI & WordPress guides for small teams in 2026",
  publisher: {
    "@type": "Organization",
    name: "Hub Central",
    url: baseUrl,
    logo: {
      "@type": "ImageObject",
      url: `${baseUrl}/images/logo.png`,
    },
  },
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable} dark h-full antialiased`}>
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schemaData }} />
        <script dangerouslySetInnerHTML={{ __html: CONSENT_BOOTSTRAP_SCRIPT }} />
        <script async src={CMP_SCRIPT_URL} />
      </head>
      <body className="flex min-h-full flex-col bg-[var(--background)] text-[var(--foreground)] selection:bg-amber-200 selection:text-amber-900 dark:selection:bg-amber-800 dark:selection:text-amber-100">
        <ConsentProvider>
          <ReadingProgress />
          <Nav />
          <main className="flex-1">{children}</main>
          <Footer />
        </ConsentProvider>
      </body>
    </html>
  );
}
