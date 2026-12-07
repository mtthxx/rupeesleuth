import type { Metadata } from "next";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "RupeeSleuth — Indian UPI Expense Tracker & Analytics Dashboard",
  description:
    "Full-stack personal expense tracker for Indian UPI & bank statements with trend-based monthly forecasting, Recharts visualizations, behavioral Expense Detective inference, and trainable VPA mappings.",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var stored = localStorage.getItem('rupeesleuth-theme');
    var dark = stored === 'dark' || (!stored && !window.matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[#FAFAFA] text-[#09090B] antialiased transition-colors duration-200 selection:bg-[#2563EB]/15 selection:text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA] dark:selection:bg-[#60A5FA]/20 dark:selection:text-[#FAFAFA]">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
