'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';

export default function SiteAnalytics({ gaId }) {
  const pathname = usePathname();
  if (!gaId || pathname === '/admin' || pathname?.startsWith('/admin/')) return null;

  return <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
      <Script id="ikinovac-ga4" strategy="afterInteractive">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        window.gtag = gtag;
        gtag('js', new Date());
        gtag('config', '${gaId}', { anonymize_ip: true });
      `}</Script>
  </>;
}
