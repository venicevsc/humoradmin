import type { Metadata } from "next";
import { Comic_Neue } from "next/font/google";
import "./globals.css";

// Comic Sans isn't installed on phones, so Comic Neue is the web fallback.
const comicNeue = Comic_Neue({
  variable: "--font-comic-neue",
  weight: ["400", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Humor Admin",
  description: "Admin area for the Venice-Style Captions database.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={comicNeue.variable}>
      <body>{children}</body>
    </html>
  );
}
