import Link from 'next/link';
import { DownloadSection } from '@/components/DownloadSection';
import { HeroCanvas } from '@/components/HeroCanvas';
import { ArrowRightIcon, GithubIcon } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { SiteHeader } from '@/components/SiteHeader';
import { CHANGELOG_LABELS, FAQ_ITEMS, RELEASE_META } from '@/lib/releases';

const FEATURES = [
  {
    index: '01',
    title: '纯本地离线高速图库',
    desc: '打开本地照片文件夹直接索引原路径，不复制冗余文件、不上传任何云端服务器，充分保护学生与家长的隐私安全。',
  },
  {
    index: '02',
    title: '拼音首字母秒级标注',
    desc: '输入中文、全拼或首字母即可快速筛选学生，支持键盘方向键切换照片与连续批量标注，联班活动也轻松应对。',
  },
  {
    index: '03',
    title: '内置 AI 去水印预览替换',
    desc: '针对常见角标水印提供本地预览修复，确认效果满意后再勾选替换，同时保留全部标注关系并支持随时恢复原图。',
  },
  {
    index: '04',
    title: '按班级与学生一键归档',
    desc: '导出时自动按班级和学生生成独立文件夹，合照自动复制到每位被标注学生的目录中，并附带完整归档清单。',
  },
];

export default function HomePage() {
  const recentLogs = RELEASE_META.changelog.slice(0, 2);

  return (
    <>
      <JsonLd />
      <SiteHeader />

      <main>
        {/* Hero */}
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="status-pill">
                <span className="status-dot" aria-hidden="true" />
                <span>
                  v{RELEASE_META.version} 正式版 · 免费开源筹备中
                </span>
              </div>

              <h1 className="hero-title">
                <span className="hero-title-muted">专为老师打造的</span>
                <span className="hero-title-main">
                  <span className="guide-v" aria-hidden="true" />
                  <span className="guide-h" aria-hidden="true" />
                  班级照片整理工具
                </span>
              </h1>

              <p className="hero-desc">
                打开本地文件夹，用拼音秒速标注学生姓名，合照自动归档到每位学生的专属文件夹。零云端上传、零繁琐配置，让每次活动后的发图工作轻松收尾。
              </p>

              <div className="hero-cta-row">
                <a href="#download" className="btn btn-dark">
                  免费下载桌面版
                </a>
                <Link href="/changelog" className="btn btn-light">
                  查看更新日志
                </Link>
              </div>

              <div className="trust-block">
                <div className="trust-label">CORE GUARANTEES</div>
                <div className="trust-items">
                  <span>纯本地存储</span>
                  <span>macOS &amp; Windows</span>
                  <span>签名自动更新</span>
                  <span>持续开源维护</span>
                </div>
              </div>
            </div>

            <HeroCanvas />
          </div>
        </section>

        {/* Features */}
        <section id="features" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">核心功能</div>
              <h2 className="section-title">为真实班级场景而设计</h2>
              <p className="section-desc">
                从导入学生名单、快速筛选标注到导出分发，每一步都围绕高频操作做了极简打磨。
              </p>
            </div>

            <div className="features-grid">
              {FEATURES.map((item) => (
                <article key={item.index} className="feature-card">
                  <span className="feature-index">{item.index}</span>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Downloads */}
        <DownloadSection />

        {/* Changelog Preview */}
        <section id="changelog" className="section">
          <div className="container">
            <div className="section-head-row">
              <div className="section-head">
                <div className="eyebrow">更新日志</div>
                <h2 className="section-title">最近版本动态</h2>
                <p className="section-desc">
                  每次发版均同步更新至官网与桌面端应用内更新弹窗。
                </p>
              </div>
              <Link href="/changelog" className="btn btn-light btn-sm">
                <span>查看全部记录</span>
                <ArrowRightIcon size={15} />
              </Link>
            </div>

            <div className="changelog-grid">
              {recentLogs.map((entry, idx) => (
                <article key={entry.version} className="changelog-card">
                  <div className="changelog-head">
                    <div className="changelog-version-wrap">
                      <strong className="changelog-version">v{entry.version}</strong>
                      {idx === 0 && <span className="latest-pill">最新</span>}
                    </div>
                    <span className="changelog-date">{entry.date}</span>
                  </div>
                  <p className="changelog-summary">{entry.summary}</p>
                  <ul className="changelog-items">
                    {entry.items.map((item, i) => (
                      <li key={i}>
                        <span className={`tag-badge tag-${item.type}`}>
                          {CHANGELOG_LABELS[item.type]}
                        </span>
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Open Source & Feedback */}
        <section id="contact" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">开源与反馈</div>
              <h2 className="section-title">欢迎随时交流与提出建议</h2>
              <p className="section-desc">
                班照通正在持续打磨与筹备开源，你的每一条真实使用反馈都会帮助它变得更好用。
              </p>
            </div>

            <div className="contact-grid">
              <article className="contact-card">
                <h3>GitHub 开源仓库</h3>
                <p>
                  我们后续会将完整代码开源维护，欢迎关注仓库动态、点亮 Star，或者在 Issues 中提交 bug 反馈与新功能想法。
                </p>
                <div className="contact-actions">
                  <a
                    href={RELEASE_META.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-dark btn-sm"
                  >
                    <GithubIcon size={16} />
                    <span>访问 GitHub 仓库</span>
                  </a>
                  <a
                    href={RELEASE_META.releasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-light btn-sm"
                  >
                    查看 Releases
                  </a>
                </div>
              </article>

              <article className="contact-card wechat-card">
                <div className="wechat-qr-box">
                  <img
                    src="/wechat-qr.jpg"
                    alt="班照通作者微信二维码（Keylen）"
                    width={144}
                    height={192}
                  />
                </div>
                <div className="wechat-info">
                  <h3>添加作者微信</h3>
                  <p>
                    如果你在使用中遇到安装、更新或标注问题，或有希望支持的新场景，欢迎微信扫码直接联系我反馈。
                  </p>
                  <p className="changelog-date">作者：Keylen</p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">常见问题</div>
              <h2 className="section-title">使用前你可能关心的问题</h2>
            </div>

            <div className="faq-list">
              {FAQ_ITEMS.map((item) => (
                <details key={item.q} className="faq-item">
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            © {new Date().getFullYear()} 班照通 (bzt.kkobj.xyz) · 当前版本 v{RELEASE_META.version}
          </div>
          <div className="footer-links">
            <Link href="/#features">功能特性</Link>
            <Link href="/#download">下载安装</Link>
            <Link href="/changelog">更新日志</Link>
            <a href="/latest.json">更新清单</a>
            <a
              href={RELEASE_META.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
