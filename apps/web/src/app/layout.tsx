import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/shell/app-shell";
import "./globals.css";

// next/font downloads Inter at build time and serves it from this origin: no runtime font requests.
// No weight list: the variable font carries every weight in one file.
const inter = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "siteless", template: "%s · siteless" },
  description: "Find local businesses that still have no real website.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // next-themes sets the theme class before paint, so the server markup differs on purpose.
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <body>
        <a
          href="#main"
          className="sr-only z-50 rounded-2 bg-ink px-3 py-2 font-medium text-ink-fg focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <Providers>
            <AppShell>{children}</AppShell>
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}
