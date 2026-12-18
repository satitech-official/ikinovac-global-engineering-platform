import { pageMetadata } from '@/lib/site-cms';
import PublicPage from '@/components/PublicPage';
import InsightsPage from '@/components/InsightsPage';
import { insights } from '@/lib/content';

export const metadata = pageMetadata('/insights/', {
  title: 'Industrial Procurement Knowledge Hub',
  description: 'Technical guides on valves, engineering procurement, global sourcing, materials and project supply for international industrial buyers.',
  alternates: { canonical: '/insights/', languages: { en: '/insights/', 'x-default': '/insights/' } },
  keywords: [
    'industrial engineering knowledge',
    'engineering procurement guide',
    'industrial valve selection',
    'global sourcing guide',
    'industrial project procurement',
    'international industrial buyers'
  ],
  openGraph: {
    title: 'Industrial Engineering Knowledge Hub | IKINOVAC GLOBAL',
    description: 'Engineering, sourcing and procurement resources for international industrial buyers and project teams.',
    url: '/insights/',
    images: ['/og.png']
  }
});

export default function Page() {
  const siteUrl = 'https://www.ikinovac.com';
  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'IKINOVAC GLOBAL Industrial Engineering Knowledge Hub',
    url: `${siteUrl}/insights`,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: insights.map((article, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: article.title,
        url: `${siteUrl}/insights/${article.slug}`
      }))
    }
  };
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
      { '@type': 'ListItem', position: 2, name: 'Insights', item: `${siteUrl}/insights` }
    ]
  };
  return <PublicPage>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
    <InsightsPage />
  </PublicPage>;
}
