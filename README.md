# 拾光 · 班级相册

本机运行的 Next.js 人工标注工具。照片、SQLite 数据库和标注都保存在本机。

```bash
npm install
npm run import
npm run dev
```

访问 http://127.0.0.1:43187。默认导入上一级目录的 `qzone-2026-10-31`；也可以在页面中填写任意本机相册目录。

```bash
npm run import -- /完整路径/照片目录 "相册名称"
npm run build
npm start
```

开发与生产均绑定 `127.0.0.1:43187`。不要同时启动两个服务。Node.js 最低 22.19（使用内置 `node:sqlite`，此版本会输出实验性功能提示）。

## 使用

- 卡片下拉多选姓名，或先选一个孩子再连续点照片。修改自动保存，失败时点击卡片内“重试保存”。
- 姓名支持中文、拼音、首字母和混合输入，名单中的别名可补充多音字读音。默认名单来自截图，生僻字请核对；手写姓名用“待确认姓名”占位。
- 顶部统计按整个当前相册计算，不受分页和筛选影响；不包含垃圾箱。照片绑定关系跨相册复用，丢弃状态仅作用于当前相册。
- “无人”表示已检查，没有名单中的孩子；只有没有绑定的照片才能设置。
- 丢弃后可在垃圾箱恢复，不删除原图或姓名绑定。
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
