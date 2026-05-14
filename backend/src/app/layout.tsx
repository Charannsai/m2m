import type { ReactNode } from 'react';

export const metadata = {
  title: 'Adaptive Privacy Messaging — Relay',
  description: 'Backend coordination service. No plaintext messages stored.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'ui-sans-serif, system-ui', padding: 24 }}>
        {children}
      </body>
    </html>
  );
}
