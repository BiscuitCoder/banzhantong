import type { MetadataRoute } from 'next';
import { RELEASE_META } from '@/lib/releases';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${RELEASE_META.siteUrl}/`,
      lastModified: new Date(RELEASE_META.releasedAt),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}
