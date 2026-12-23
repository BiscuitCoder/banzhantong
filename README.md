# 拾光 · 班级相册
## 桌面版

Mac 打开对应芯片的 DMG，将「拾光相册」拖到应用程序。Windows x64 运行 NSIS 安装包。测试包未做发布签名或 Apple 公证。

打开后先在「孩子名单」添加姓名，再从「导入本机照片」选择文件夹。导入会复制原图，单张上限 50 MB。重复导入同一目录会更新相册名并补充新照片。「生成姓名归档」会询问输出位置，之后可在「导出记录」打开文件夹。

桌面版复用 React 页面，通过 Tauri 调用 Rust 和 SQLite，不启动 HTTP 服务。桌面图库独立于 Web 版，首次启动为空。退出应用后备份整个目录，归档文件另行备份。

- macOS 使用 `~/Library/Application Support/com.biscuitcoder.classalbum/`
- Windows 使用 `%LOCALAPPDATA%\com.biscuitcoder.classalbum\`

图片工具、邮件发送和局域网访问目前仅在 Web 版提供。

### 桌面开发

开发机器需安装 Node.js 22.19+、Rust stable 和对应平台的 Tauri 2 编译环境。使用 npm 安装依赖。

```bash
npm ci
npm run desktop:dev
npm run desktop:ui
cargo test --manifest-path src-tauri/Cargo.toml --release
# macOS
npm run desktop:build -- --bundles dmg
# 在 Apple Silicon 上构建 Intel 版
rustup target add x86_64-apple-darwin
npm run desktop:build -- --target x86_64-apple-darwin --bundles dmg
# Windows x64
npm run desktop:build -- --bundles nsis
```

产物位于 `src-tauri/target/[可选目标架构]/release/bundle/`。GitHub Actions 的 Desktop installers 工作流可手动运行或由 `desktop-v*` 标签触发，仅保存构建产物。

## Web 版


本机运行的 Next.js 人工标注工具。照片、SQLite 数据库和标注都保存在本机。

```bash
npm install
npm run import
npm run dev
```

访问 http://127.0.0.1:43187；开发模式默认监听 `0.0.0.0:43187`，同一局域网可直接访问 `http://本机局域网IP:43187`。所有 IPv4 网卡均开放，开发服务无登录验证，仅在可信网络使用。仅本机开发可运行 `ALBUM_HOST=127.0.0.1 npm run dev`。默认导入上一级目录的 `qzone-2026-10-31`；也可以在页面中填写任意本机相册目录。

```bash
npm run import -- /完整路径/照片目录 "相册名称"
npm run build
npm start
```

局域网使用上面的生产启动命令。默认同时提供本机入口和 `192.168.31.x` 网段入口，手机连接同一 Wi-Fi 后打开终端打印的局域网地址。IP 变化后重启服务。仅在可信网络使用，HTTP 不加密。同网段设备无需密码即可查看、修改和删除相册照片。目录导入、邮件发送请使用本机地址。设置 `ALBUM_HOST=127.0.0.1 npm start` 可关闭共享。不要同时启动两个服务。Node.js 最低 22.19（使用内置 `node:sqlite`，此版本会输出实验性功能提示）。

## 使用

- PC 宽屏每行五张照片，加粗主题色外框表示已标记。照片可放大，按 Esc 缩小；图片工具按钮悬停时显示。旋转仅在当前页面临时生效，刷新后复原，不保存到数据库。
- 悬停“添加孩子”展开悬浮的三列紧凑名单，不挤压卡片，自动聚焦搜索框。姓名默认按拼音字母排序，最多显示三个汉字宽；面板最大宽度 238px、名单最大高度 240px，过长时可在内部滚动。展开、收起有动画。
- 归档成功仅显示约 4.5 秒的 Toast，完成状态不常驻占用页面。
- Tab 栏最右侧的“上传照片”支持多选 JPEG、PNG、WebP（单张不超过 50MB），保存到当前本机相册，自动命名为“日期_照片ID.扩展名”，重复内容不重复添加。显示逐张进度、去重数量和失败文件。
- 也可以先选一个孩子再连续点照片。修改自动保存，失败时点击卡片内“重试保存”。
- 照片整页展示，不分页；缩略图使用浏览器原生懒加载和异步解码，滚动接近时才加载图片。
- 姓名支持中文、拼音、首字母和混合输入，名单中的别名可补充多音字读音。默认名单来自截图，生僻字请核对；手写姓名用“待确认姓名”占位。
- 顶部统计按整个当前相册计算，不受筛选影响；不包含垃圾箱。照片绑定关系跨相册复用，丢弃状态仅作用于当前相册。
- 顶部学生数量为 0 时置灰，有绑定照片后亮起。侧栏通过顶部按钮整体收起或展开。
- 搜索名单和顶部学生按拼音排序；卡片里的姓名按实际选择顺序显示，取消后重新选择会排到末尾，刷新后保持。
- 姓名面板在鼠标移出后保持展开；悬停另一个“添加孩子”时切换，点击外部区域或按 Esc 关闭。选中姓名后清空搜索并重新聚焦，可连续选择。
- “无人”表示已检查，没有名单中的孩子；只有没有绑定的照片才能设置。
- 丢弃后可在垃圾箱恢复，不删除原图或姓名绑定。
- 垃圾箱卡片可“彻底删除”，需再次确认；从当前相册永久移除，没有其他相册引用时同时删除图库原图、缩略图和姓名绑定。导入来源文件与已有归档保留，重新导入源文件仍可重新加入图库。
- “生成姓名归档”按当时绑定快照复制原图；只导出启用孩子和非垃圾箱照片。每次生成独立文件夹，合照可复制到多人目录。

## 数据与备份

`data/album.sqlite` 保存名单、相册、绑定、垃圾箱状态和归档进度；`data/originals` 是按 SHA-256 命名的原图，`data/thumbnails` 是可重新生成的缩略图。原始导入文件保留。重复导入同一目录只补充新照片，不清空已有标注。目录内的图片按内容去重。

`exports/` 保存独立姓名归档及 `归档清单.json`。原图、数据库、归档不进入 Git。备份时先停止服务，复制整个 `data` 目录；如需保留历史归档，再复制 `exports`。移动项目后可直接启动，应用内原图不依赖旧来源目录。

测试可用 `CLASS_ALBUM_DATA` 和 `CLASS_ALBUM_EXPORTS` 指定隔离的数据目录。

```bash
npm run typecheck
npm test
npm run test:e2e
```

接口位于 `/api/albums`、`/api/children`、`/api/albums/:id/photos`、`/api/albums/:id/stats`、`/api/albums/:id/export`、`/api/exports/:id` 和 `/api/images/:sha256`。图片通过 ID 读取，`?size=original` 返回原图。
