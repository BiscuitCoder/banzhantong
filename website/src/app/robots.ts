import type { MetadataRoute } from 'next';
import { RELEASE_META } from '@/lib/releases';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
    },
    sitemap: `${RELEASE_META.siteUrl}/sitemap.xml`,
    host: RELEASE_META.siteUrl,
  };
}
