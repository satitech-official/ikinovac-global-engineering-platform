import { pageMetadata } from '@/lib/site-cms';
import PublicPage from '@/components/PublicPage';
import CataloguePage from '@/components/CataloguePage';
import { catalogueCategories } from '@/lib/catalogue';

export const metadata = pageMetadata('/products/', {
  title: 'Industrial Products & Supply Directory',
  description: 'Explore 12 industrial product categories including valves, actuators, piping, flanges, instruments, pumps and MRO products. Request global sourcing support from IKINOVAC.',
  alternates: { canonical: '/products/', languages: { en: '/products/', 'x-default': '/products/' } },
  keywords: [
    'industrial products supplier',
    'global industrial equipment supplier',
    'valves and automation supplier',
    'pipe fittings flanges supplier',
    'industrial instrumentation supplier',
    'MRO supplier',
    'engineering procurement supplier'
  ],
  openGraph: {
    title: 'Industrial Products & Global Engineering Supply | IKINOVAC GLOBAL',
    description: 'Explore industrial product families and start an RFQ for international sourcing, procurement and project supply.',
    url: '/products/',
    images: ['/og.png']
  }
});

export default function ProductsPage() {
  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'IKINOVAC GLOBAL Industrial Product Directory',
    url: 'https://www.ikinovac.com/products/',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: catalogueCategories.map((category, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: category.name,
        url: `https://www.ikinovac.com/products/${category.slug}/`
      }))
    }
  };
  return <PublicPage>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }} />
    <CataloguePage />
  </PublicPage>;
}
