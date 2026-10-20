import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "APAC NREN Cybersecurity Readiness Benchmark",
    template: "%s · APAC NREN Cyber Readiness",
  },
  description:
    "Cybersecurity readiness benchmark for Asia-Pacific National Research and Education Networks. An ISIF Asia Fellowship project supported by the APNIC Foundation.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-paper focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
