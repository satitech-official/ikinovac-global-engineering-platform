import { globalMarkets } from '@/lib/markets';
import { catalogueProducts, catalogueCategories } from '@/lib/catalogue';
import Editor from './editor';
import './style.css';

export const metadata = {
  title: 'Content management',
  robots: { index: false, follow: false },
  alternates: { canonical: '/admin/' }
};

const corePages = [
  ['/', 'Home', true],
  ['/company/', 'Company', true],
  ['/products/', 'Products'],
  ['/industries/', 'Industries', true],
  ['/solutions/', 'Solutions', true],
  ['/global-presence/', 'Global presence', true],
  ['/contact/', 'Contact', true],
  ['/insights/', 'Insights'],
  ['/insights/ball-valve-vs-gate-valve/', 'Ball valve vs gate valve'],
  ['/insights/material-selection/', 'Material selection'],
  ['/insights/oil-gas-procurement-checklist/', 'Oil and gas procurement checklist'],
  ['/insights/piping-flange-rfq-guide/', 'Piping and flange RFQ guide'],
  ['/insights/procurement/', 'Procurement'],
  ['/insights/valve-selection/', 'Valve selection'],
  ['/products/compare/', 'Product comparison'],
  ['/global-presence/africa/', 'Africa overview'],
  ...globalMarkets.map(market => [`/global-presence/${market.slug}/`, `Market: ${market.slug}`])
];

export default function AdminPage() {
  return <Editor
    pages={[...corePages, ...catalogueCategories.map(category => [`/products/${category.slug}/`, category.name])]}
    products={catalogueProducts.map(({ id, name, description, cardImage, imageAlt, category }) => ({ id, name, description, cardImage, imageAlt, category }))}
  />;
}
