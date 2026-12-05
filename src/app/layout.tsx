import type { Metadata, Viewport } from 'next';
import { Instrument_Sans, Newsreader } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
  display: 'swap',
});

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-serif',
  display: 'swap',
});

const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.NODE_ENV === 'production'
      ? 'https://cashpilot.dpdns.org'
      : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'CashPilot · Cash Flow Planning for Businesses',
  description:
    'Upload read-only CSV or PDF bank statements to track bills, late invoices, and upcoming cash flow.',
  openGraph: {
    type: 'website',
    siteName: 'CashPilot',
    title: 'CashPilot · Cash Flow Planning for Businesses',
    description:
      'Upload read-only CSV or PDF bank statements to track bills, late invoices, and upcoming cash flow.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CashPilot · Cash Flow Planning for Businesses',
    description:
      'Upload read-only CSV or PDF bank statements to track bills, late invoices, and upcoming cash flow.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${instrumentSans.variable} ${newsreader.variable}`}>
      <body className="font-sans min-h-[100svh] bg-canvas text-ink">
        {children}
        <Toaster
          position="top-center"
          mobileOffset={{ top: 'max(16px, env(safe-area-inset-top))' }}
          toastOptions={{
            className: 'bg-ink text-canvas border border-line text-xs rounded-xl',
          }}
        />
      </body>
    </html>
  );
}
