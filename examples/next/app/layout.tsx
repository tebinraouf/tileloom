import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@tileloom/react/styles.css';
import './globals.css';

export const metadata: Metadata = { title: 'tileloom example: Next.js' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
