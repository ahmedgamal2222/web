import './globals.css';

export const metadata = {
  title: 'المجرة الحضارية',
  description: 'Civilization Galaxy — شبكة المؤسسات الحضارية العالمية',
  icons: {
    icon: '/cosmos/mark.svg',
    shortcut: '/cosmos/mark.svg',
    apple: '/cosmos/mark.svg',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: any) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="icon" href="/cosmos/mark.svg" type="image/svg+xml" />
      </head>
      <body>{children}</body>
    </html>
  );
}