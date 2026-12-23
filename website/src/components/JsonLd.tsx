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
      '专为学校老师打造的班级活动照片整理归类工具。选好照片点一下学生名字，合照自动分给对应的每个孩子，直接按姓名导出文件夹。',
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
