import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { AuthProvider } from '@/components/AuthProvider';
import { CustomerOrderNotifier } from '@/components/CustomerOrderNotifier';
import { CustomerBottomNav } from '@/components/CustomerBottomNav';
import { NotificationProvider } from '@/components/NotificationProvider';
import './globals.css';

const plusJakarta = localFont({
  src: '../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
  weight: '200 800',
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = localFont({
  src: '../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  weight: '100 800',
  variable: '--font-mono',
  display: 'swap',
});

const metadataBaseUrl =
  process.env.APP_URL ??
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(metadataBaseUrl),
  title: 'Aci Rivi — Seblak Prasmanan',
  description:
    'Pesan seblak prasmanan Aci Rivi secara online: pilih topping sendiri, atur waktu pengambilan, bayar QRIS, dan pantau status pesanan.',
  openGraph: {
    title: 'Aci Rivi — Seblak Prasmanan',
    description:
      'Pesan seblak prasmanan Aci Rivi: pilih topping bebas, ambil di tempat tanpa antre.',
    type: 'website',
    images: [
      {
        url: '/images/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Aci Rivi — Seblak Prasmanan',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Aci Rivi — Seblak Prasmanan',
    description:
      'Pesan seblak prasmanan Aci Rivi: pilih topping bebas, ambil di tempat tanpa antre.',
    images: ['/images/og-image.png'],
  },
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/apple-touch-icon.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F7F6F5] font-sans text-stone-900 antialiased selection:bg-orange-100 selection:text-orange-900"
      >
        <AuthProvider>
          <NotificationProvider>
            {children}
            <CustomerBottomNav />
          </NotificationProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#DC2626',
};

 