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
    title: '本地存储，安全免上传',
    desc: '在「标签管理」中按人物、品类、场景或设备建好标签组，直接读取本机照片文件夹，无需注册与上传。',
  },
  {
    index: '02',
    title: '多标签检索与自动归档',
    desc: '支持关键词、拼音及首字母快速搜索打标，一张照片可打多个标签，导出时自动按标签建文件夹归类。',
  },
  {
    index: '03',
    title: '内置实用批量工具',
    desc: '自带批量重命名（模板编号、日期格式、前后缀与查找替换）、批量改格式与压缩（JPG / PNG / WebP / HEIC）及豆包角标去水印。',
  },
  {
    index: '04',
    title: '应用自检修复与在线更新',
    desc: '内置本地自检与自动备份修复，排查损坏文件与异常缓存；支持轻量性能模式与软件内一键在线升级。',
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
                <span className="hero-title-main">各归其类。</span>
              </h1>

              <p className="hero-desc">
                在电脑上用标签整理照片，无论是活动照片、商品分类、人员分组、设备巡检还是摄影素材，导出时自动按标签建好文件夹，多标签照片会自动归入每个对应目录。
              </p>

              <ul className="hero-scenes" aria-label="适用场景">
                {['活动照片', '商品分类', '学校与团建', '摄影交付', '设备巡检', '素材整理'].map(scene => (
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
              <div className="eyebrow">产品特性</div>
              <h2 className="section-title">本地整理、批处理与维护，一站搞定</h2>
              <p className="section-desc">
                全程在自己电脑本地运行，无需注册与上传，整理完还能顺手批量处理。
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
