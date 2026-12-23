import type { MetadataRoute } from 'next';
import { RELEASE_META } from '@/lib/releases';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date(RELEASE_META.releasedAt);
  return [
    {
      url: `${RELEASE_META.siteUrl}/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${RELEASE_META.siteUrl}/changelog`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
  ];
}
