import { FAQ_ITEMS, RELEASE_META } from '@/lib/releases';

export function JsonLd() {
  const softwareApp = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: '班照通',
    alternateName: 'BanZhaoTong',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'macOS, Windows',
    softwareVersion: RELEASE_META.version,
    datePublished: RELEASE_META.releasedAt,
    description:
      '专为幼儿园与中小学老师打造的本地班级照片整理、拼音快速标注、AI去水印与按学生自动归档桌面工具。',
    url: RELEASE_META.siteUrl,
    downloadUrl: `${RELEASE_META.siteUrl}/#download`,
    softwareHelp: `${RELEASE_META.siteUrl}/changelog`,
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
