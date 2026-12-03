import { Playfair_Display, Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
});

export const metadata = {
  title: "DevoteeMatch by ISKCON Gorakhpur Grihastha Devotees",
  description: "Find your eternal companion in Krishna consciousness. A sacred matrimonial platform for sincere ISKCON devotees.",
  icons: {
    icon: "/favicon.ico",
  },
};

/** @type {import("next").Viewport} */
export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${playfair.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#FDF8F0] text-[#3F2A1E]">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
