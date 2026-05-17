import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Footer } from "@/components/footer/footer";
import { QueryProvider } from "@/providers/queryProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "vroom-vroom — Training Intelligence",
  description: "Training intelligence for runners and trail runners",
  icons: {
    icon: "/vroom-vroom.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='en' className='dark'>
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased min-h-screen`}
      >
        <QueryProvider>
          <main className='flex-grow min-h-screen'>{children}</main>
          <Footer />
        </QueryProvider>
      </body>
    </html>
  );
}
