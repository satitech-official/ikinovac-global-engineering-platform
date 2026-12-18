import { pageMetadata } from '@/lib/site-cms';
import PublicPage from '@/components/PublicPage';
import ProductComparePage from '@/components/ProductComparePage';

export const metadata = pageMetadata('/products/compare/', {
  title: 'Product Directory',
  description: 'Explore industrial product families and send a direct requirement to IKINOVAC Global.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/products/' }
});

export default function Page() {
  return <PublicPage><ProductComparePage /></PublicPage>;
}
