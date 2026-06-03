import type { Metadata } from "next";
import { Syne, Space_Mono } from "next/font/google";
import "./globals.css";
import { Footer } from "@/components/footer/footer";
import { QueryProvider } from "@/providers/queryProvider";

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const spaceMono = Space_Mono({
  variable: "--font-space-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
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
    <html lang='en'>
      <body
        className={`${syne.variable} ${spaceMono.variable} font-sans antialiased min-h-screen`}
      >
        <QueryProvider>
          <main className='flex-grow min-h-screen'>{children}</main>
          <Footer />
        </QueryProvider>
      </body>
    </html>
  );
}
