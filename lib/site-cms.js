import content from '@/data/site-cms.json';

export const pageCopy = path => content.pages[path] || {};
export const productCopy = id => content.products[id] || {};

export function pageMetadata(path, defaults) {
  const { title, description, socialTitle, socialDescription, socialImage, keywords } = pageCopy(path);
  if (!title && !description && !socialTitle && !socialDescription && !socialImage && !keywords) return defaults;

  const sharing = {
    ...(socialTitle || title ? { title: socialTitle || title } : {}),
    ...(socialDescription || description ? { description: socialDescription || description } : {}),
    ...(socialImage ? { images: [socialImage] } : {})
  };

  return {
    ...defaults,
    ...(title ? { title: { absolute: title } } : {}),
    ...(description ? { description } : {}),
    ...(keywords ? { keywords: keywords.split(',').map(word => word.trim()).filter(Boolean) } : {}),
    openGraph: { url: path, images: ['/og.png'], ...defaults.openGraph, ...sharing },
    twitter: { card: 'summary_large_image', images: ['/og.png'], ...defaults.twitter, ...sharing }
  };
}
