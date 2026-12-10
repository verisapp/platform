// Root layout. The site's look comes from the prototype's stylesheets (public/css) and its
// self-hosted fonts, loaded exactly as the static pages did. The login modal (AuthIsland) is mounted
// on every page; the session is read on the server so the first paint already knows who is logged in.

import type { Metadata } from 'next';
import { AuthIsland } from '@/components/auth/AuthIsland';
import { loginConfigured } from '@/lib/server/privy';
import { currentSession } from '@/lib/server/session';

export const metadata: Metadata = {
  title: 'Veris',
  icons: { icon: { url: '/assets/favicon.svg', type: 'image/svg+xml' } },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await currentSession();
  const privyAppId = loginConfigured() ? (process.env.PRIVY_APP_ID ?? null) : null;
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/assets/fonts/geist-pixel-square.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/assets/fonts/geist-variable.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="stylesheet" href="/css/site.css" precedence="default" />
        {/* Login modal styles live with the app shell styles, as in the prototype. */}
        <link rel="stylesheet" href="/css/shell.css" precedence="default" />
      </head>
      <body>
        {children}
        <AuthIsland privyAppId={privyAppId} loggedIn={session !== null} />
      </body>
    </html>
  );
}
