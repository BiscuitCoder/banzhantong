<p align="center">
  <img src="desktop/icon.svg" width="84" height="84" alt="班照通图标" />
</p>

<h1 align="center">班照通</h1>

<p align="center">
  专为学校老师打造的班级活动照片整理归类开源桌面工具。<br />
  拍完几百张班级活动照，标记好学生，导出时自动按姓名分好文件夹。
</p>

<p align="center">
  <a href="https://bzt.kkobj.xyz"><strong>访问官网</strong></a> ·
  <a href="https://github.com/BiscuitCoder/banzhantong/releases"><strong>下载安装包</strong></a> ·
  <a href="mailto:uunemail@qq.com"><strong>反馈邮箱</strong></a>
</p>

---

## 界面预览

<p align="center">
  <img width="1432" height="1140" alt="image" src="https://github.com/user-attachments/assets/709d9919-e74d-42a0-ac31-e5ae23a01934" />

</p>

---

## 解决什么问题

每次运动会、春游、课堂活动结束，老师往往要面对几百张混在一起的照片：

- **手动挑图太耗时**：要在文件夹里反复翻看、拖拽、重命名，一张张发给家长；
- **合照分发容易漏**：一张合照里有 3～5 个学生，需要分别复制到每位学生的文件夹里；
- **隐私安全有顾虑**：孩子照片不适合上传到不明网盘或第三方云端工具处理；
- **角标水印碍观感**：部分导出的照片带有角标水印，需要逐张处理且担心弄丢原图。

## 如何解决

班照通采用 **纯本地离线架构**（Tauri v2 + Rust + SQLite），从源头把「挑图 → 标注 → 归档 → 发家长」变成一条顺手的工作流：

| 痛点 | 班照通的做法 |
| --- | --- |
| 隐私与体积 | 直接读取本地文件夹原路径建立索引，**不上传云端、不复制冗余原图**，保护学生隐私并节省磁盘空间 |
| 选人标注慢 | 提前录入班级名单，支持**中文、全拼、首字母**混搜及键盘快捷导航；悬停「+ 添加学生」即可点选，合照可同时标记多位学生 |
| 归档易出错 | 点击「导出相册」自动按**班级 / 学生**生成独立文件夹，合照自动复制到每位被标注学生的目录中，并生成 `归档清单.json` |
| 水印不好修 | 内置本地去水印预览工具，**确认修复效果满意后再勾选替换**，保留全部标注关系，垃圾箱可随时恢复原图 |
| 升级太麻烦 | 内置签名验证的在线自动更新，优先从官网 `https://bzt.kkobj.xyz/latest.json` 拉取，备用 GitHub Releases，设置内一键重启升级 |

---

## 下载与安装

前往官网 **[https://bzt.kkobj.xyz](https://bzt.kkobj.xyz)**（自动把适配当前电脑的版本放在首位），或前往 [GitHub Releases](https://github.com/BiscuitCoder/banzhantong/releases) 获取全部历史版本：

- **macOS (Apple Silicon / Intel)**：下载对应芯片的 `.dmg`，打开后将「班照通」拖入「应用程序」。
- **Windows 10 / 11 (x64)**：下载 `.exe` 安装包，按向导完成安装。

> 注：测试包如遇系统未公证提示，macOS 可在「系统设置 → 隐私与安全性」中点击「仍要打开」。

## 四步上手

1. **导入班级名单**：在「班级管理」新建班级，支持空格、制表符、换行、顿号、中英文逗号/分号、竖线批量粘贴，重名时可编辑显示名或移除误录项。
2. **创建活动相册**：点击「我的相册」旁的 `+`，选择参加活动的班级与学生（可先建空相册，后续分批添加照片或文件夹）。修改班级名单不会影响历史相册快照。
3. **快速标注照片**：悬停照片卡片上的「+ 添加学生」，按姓名或拼音搜索点选；也支持方向键选图、`Enter` 打开名单、`Space` 放大预览、`R` 临时旋转。同一原图用于多个相册时标注相互独立。
4. **按姓名导出归档**：点击右上角「导出相册」并选择保存位置，完成后自动打开本次归档文件夹，也可在「导出记录」中随时再次打开。

## 数据与备份

支持 JPEG、PNG、WebP（单张最大 50 MB）。标注跟随相册内的原文件路径，导出前请保留原图位置与文件名。

退出应用后，可备份以下本地目录及外部原图与导出归档：

- **macOS**：`~/Library/Application Support/com.biscuitcoder.banzhaotong/`
- **Windows**：`%LOCALAPPDATA%\com.biscuitcoder.banzhaotong\`

系统设置支持按范围多选重置（二次确认需等待 5 秒），不会删除外部原图和已导出的独立归档。

---

## 项目结构

```text
.
├── desktop/              # Tauri 桌面端前端界面（React + Vite + SCSS）
├── src-tauri/            # Tauri v2 + Rust 后端（SQLite 图库、文件协议、去水印、导出与更新）
├── website/              # 官方下载与更新托管站点（Next.js 静态导出，部署于 bzt.kkobj.xyz）
├── scripts/release.mjs   # 本地发版工作流脚本（同步版本号、拉取产物、重写 latest.json）
├── release-meta.json     # 版本号、下载清单与更新日志唯一数据源
├── app/ & lib/           # 原 Web 版拾光项目（Next.js，保留兼容）
└── tests/                # 桌面端与服务测试
```

## 本地开发

开发机需安装 **Node.js 22.19+**、**Rust stable** 及对应平台的 Tauri 2 构建环境。

```bash
# 安装依赖
npm ci

# 桌面端开发与测试
npm run desktop:dev
npm run desktop:ui
npm run test:desktop
cargo test --manifest-path src-tauri/Cargo.toml --release

# 构建桌面端安装包
npm run desktop:build -- --bundles dmg                       # macOS 当前架构
npm run desktop:build -- --target x86_64-apple-darwin --bundles dmg
npm run desktop:build -- --bundles nsis                      # Windows x64

# 官网开发与静态构建（website/）
npm run website:dev
npm run website:build

# 发版工作流
npm run release:prepare -- 2.0.2
npm run release:sync -- 2.0.2
```

GitHub Actions 的 `Desktop installers` 工作流支持手动运行，或在推送 `desktop-v*` 标签时自动构建多平台安装包并生成签名更新清单 `latest.json`。

### 原 Web 版（拾光项目，复制模式）

```bash
npm run import -- /完整路径/照片目录 "相册名称"
npm run dev      # 默认监听 0.0.0.0:43187；仅本机可设 ALBUM_HOST=127.0.0.1
npm run build && npm start
npm run typecheck && npm test && npm run test:e2e
```

---

## 联系与开源共建

项目已开源，欢迎提交 Issue、分享使用场景或发起 Pull Request：

- **官网**：[https://bzt.kkobj.xyz](https://bzt.kkobj.xyz)
- **GitHub**：[https://github.com/BiscuitCoder/banzhantong](https://github.com/BiscuitCoder/banzhantong)
- **反馈邮箱**：[uunemail@qq.com](mailto:uunemail@qq.com)
