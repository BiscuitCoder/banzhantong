import { FAQ_ITEMS, RELEASE_META } from '@/lib/releases';

export function JsonLd() {
  const softwareApp = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: '照片分分',
    alternateName: 'ZhaoPianFenFen',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'macOS, Windows',
    softwareVersion: RELEASE_META.version,
    datePublished: RELEASE_META.releasedAt,
    description:
      '照片分分，各归其类。适合活动照片、商品分类、人员分组、设备巡检和摄影素材整理。在本地快速打标签，按标签导出，多标签照片自动归入每个对应目录。支持 macOS 和 Windows。',
    url: RELEASE_META.siteUrl,
    downloadUrl: `${RELEASE_META.siteUrl}/#download`,
    softwareHelp: RELEASE_META.siteUrl,
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'CNY',
    },
    author: {
      '@type': 'Person',
      name: 'Keylen (BiscuitCoder)',
      url: RELEASE_META.githubUrl,
    },
    inLanguage: 'zh-CN',
  };

  const faqPage = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApp) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPage) }}
      />
    </>
  );
}
