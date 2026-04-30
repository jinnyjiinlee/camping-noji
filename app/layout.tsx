import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '노지 캠핑 스팟',
  description: '노지 캠핑 주소를 모아 친구들과 길찾기까지 한 번에',
  appleWebApp: { capable: true, title: '노지캠핑' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1f6f43',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
