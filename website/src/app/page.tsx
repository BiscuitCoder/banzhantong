import Link from 'next/link';
import { ChangelogButton, ChangelogProvider } from '@/components/ChangelogModal';
import { HeroCanvas } from '@/components/HeroCanvas';
import { HeroDownloads } from '@/components/HeroDownloads';
import { GithubIcon } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { SiteHeader } from '@/components/SiteHeader';
import { FAQ_ITEMS, RELEASE_META } from '@/lib/releases';

const FEATURES = [
  {
    index: '01',
    title: '照片只存自己电脑，更安全',
    desc: '在「人员管理」中创建分组、录入名单，再创建相册。照片直接从本机读取，无需上传。',
  },
  {
    index: '02',
    title: '输入姓名，标记人物',
    desc: '用姓名、拼音或首字母搜索名单。遇到合照，可以一次标记多个人。',
  },
  {
    index: '03',
    title: '按姓名导出，一人一个文件夹',
    desc: '点「导出相册」并选择保存位置，软件自动按分组和姓名建好文件夹，同一张合照会分别放进每位已标记成员的文件夹。',
  },
  {
    index: '04',
    title: '自带角标去水印和在线更新',
    desc: '常用工具里顺手把角标水印处理干净，满意再替换；以后出新版本，在软件设置里点一下就能自动升级。',
  },
];

export default function HomePage() {
  return (
    <ChangelogProvider>
      <JsonLd />
      <SiteHeader />

      <main>
        {/* Hero: Clear plain-language pitch + Foolproof OS-detected downloads + Real desktop screenshot */}
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="status-pill">
                <span className="status-dot" aria-hidden="true" />
                <span>免费开源 · v{RELEASE_META.version} · 桌面版</span>
              </div>

              <h1 className="hero-title">
                <span className="hero-title-muted">照片分分，</span>
                <span className="hero-title-main">
                  <span className="guide-v" aria-hidden="true" />
                  <span className="guide-h" aria-hidden="true" />
                  人人有份。
                </span>
              </h1>

              <p className="hero-desc">
                在电脑上标记照片里的人，按姓名导出，一人一个文件夹。合照会放进每位已标记成员的文件夹。
              </p>

              <ul className="hero-scenes" aria-label="适用场景">
                {['学校活动', '公司团建', '婚礼现场', '旅行聚会', '体育赛事'].map(scene => (
                  <li key={scene}>{scene}</li>
                ))}
              </ul>
              <HeroDownloads />
            </div>

            <HeroCanvas />
          </div>
        </section>

        {/* Simple 4-step value */}
        <section id="features" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">怎么用</div>
              <h2 className="section-title">简单几步，搞定发图</h2>
              <p className="section-desc">
                从录入名单到按人导出，全程在本机完成，无需注册。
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

        {/* Compact install & update guide */}
        <section id="guide" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">安装说明</div>
              <h2 className="section-title">下载后怎么安装和更新</h2>
            </div>

            <div className="install-tips">
              <div className="tip-card">
                <strong>Mac 电脑怎么选版本？</strong>
                <p>
                  点左上角苹果图标 →「关于本机」，看到 Apple M1/M2/M3/M4 选 <strong>Apple Silicon</strong>；看到 Intel 处理器选 <strong>Intel</strong>。打开下载的 <code>.dmg</code> 拖进「应用程序」即可。
                </p>
              </div>
              <div className="tip-card">
                <strong>Windows 电脑怎么安装？</strong>
                <p>
                  下载 <strong>Windows (64位)</strong> 安装包，双击按提示下一步就能装好。数据保存在你自己的电脑上，升级或重装都不会丢照片和标注。
                </p>
              </div>
              <div className="tip-card">
                <strong>以后有新版本怎么升级？</strong>
                <p>
                  在「系统设置 → 检查更新」中下载更新并重启。旧版无法检查更新时，可从<Link href="/#download">官网下载</Link>对应的安装包。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Open Source & Feedback */}
        <section id="contact" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">开源与反馈</div>
              <h2 className="section-title">有问题随时找我反馈</h2>
              <p className="section-desc">
                如果安装、使用中遇到任何问题，或者有觉得顺手的新点子，欢迎发邮件或到 GitHub 告诉我。
              </p>
            </div>

            <div className="contact-grid">
              <article className="contact-card">
                <h3>GitHub 仓库与历史版本</h3>
                <p>
                  项目后续会逐步开源维护，所有安装包和版本记录也会同步保留在 GitHub Releases，欢迎关注或提交问题反馈。
                </p>
                <div className="contact-actions">
                  <a
                    href={RELEASE_META.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-dark btn-sm"
                  >
                    <GithubIcon size={16} />
                    <span>访问 GitHub</span>
                  </a>
                  <ChangelogButton className="btn btn-light btn-sm">
                    查看更新日志
                  </ChangelogButton>
                </div>
              </article>

              <article className="contact-card">
                <h3>联系邮箱</h3>
                <p>
                  遇到安装报错、标注异常，或者有希望新增的小功能，欢迎直接发邮件交流，附上版本号和系统类型能更快帮你定位。
                </p>
                <div className="contact-actions">
                  <a
                    href={`mailto:${RELEASE_META.supportEmail}`}
                    className="btn btn-dark btn-sm"
                  >
                    <span>发送邮件 · {RELEASE_META.supportEmail}</span>
                  </a>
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
              <h2 className="section-title">你可能想问的几个问题</h2>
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
            © {new Date().getFullYear()} 照片分分 (f.kkobj.xyz) · v{RELEASE_META.version}
          </div>
          <div className="footer-links">
            <Link href="/#features">功能介绍</Link>
            <Link href="/#download">立即下载</Link>
            <ChangelogButton className="footer-link-btn">更新日志</ChangelogButton>
            <a href={`mailto:${RELEASE_META.supportEmail}`}>{RELEASE_META.supportEmail}</a>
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
    </ChangelogProvider>
  );
}
