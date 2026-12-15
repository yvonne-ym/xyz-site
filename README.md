# xyzstudio

> 个人小工具集合站 · 中英双语 · 玩票性质
> 在线地址：<https://xyzstudio.cc>
> 仓库：`yvonne-ym/xyz-site`

## 这是什么

一个个人实验站，陆续往里放自己开发的小工具和小产品。目前没有固定方向，看到什么问题就顺手做一个；页面中英双语，同时面向国内和海外访客。怎么顺手怎么来，不设太多规矩。

## 现有工具

### LLM Token 成本计算器 — `token-calculator/`

- 覆盖 16 个主流模型：OpenAI / Anthropic / Google / DeepSeek / Zhipu
- 输入文本实时统计 token 数，估算单次调用与日 / 月 / 年 API 成本
- 分词器（js-tiktoken）本地托管，按模型选择编码（`o200k_base` / `cl100k_base`）；加载失败时自动降级为字符比例估算

### 城市生活成本与购买力换算 — `purchasing-power/`

- 24 个城市 / 数字游民候选地，生活成本分档与购买力横向对比
- 价格数据经 Numbeo 人工核实；样本不足的城市保留估算值，并在页面标注

## 技术栈

- **纯静态**：HTML + 原生 CSS / JS，无后端、无数据库、无服务端渲染
- **Tailwind CSS v3**：本地 CLI 构建，将 `assets/input.css` 编译为全站共用的 `assets/app.css`
- **部署**：`main` 分支自动部署到 Cloudflare Pages；Cloudflare 端不跑构建
- **双语**：`common.js` 统一管理 i18n，文案通过 `data-i18n` / `data-i18n-placeholder` 绑定，语言偏好存在 localStorage

## 目录结构

```
xyz-site/
├── index.html                  # 首页：工具导航 + 双语切换
├── 404.html
├── privacy.html                # 合规页
├── disclaimer.html
├── contact.html
├── robots.txt
├── sitemap.xml
├── package.json
├── tailwind.config.js
├── .gitignore
├── assets/
│   ├── theme.css               # 中性色板与组件样式（CSS 变量）
│   ├── input.css               # Tailwind 源入口
│   ├── app.css                 # Tailwind 构建产物（勿手改）
│   ├── common.js               # i18n、工具注册表、格式化公共逻辑
│   ├── favicon.svg
│   ├── og-home.png             # 首页社交分享图
│   ├── og-cover.png            # 工具页社交分享图
│   └── lib/
│       └── js-tiktoken.esm.js  # 本地托管分词器
├── token-calculator/
│   └── index.html              # LLM Token 成本计算器（模型价格表内嵌）
└── purchasing-power/
    ├── index.html
    └── js/
        ├── app.js
        ├── cities.js          # 城市数据
        └── engine.js
```

## 本地开发

### 环境要求

- **只看页面**：不需要 Node，任选一个本地静态服务器即可
- **改样式 / 加 Tailwind 类**：需要 Node 18+（仅用于 CSS 构建）

### 常用命令

```bash
npm install         # 首次安装依赖（tailwindcss）
npm run build:css   # 重新构建 assets/app.css
npm run watch:css   # 监听改动，自动重建
```

### 本地预览

建议起一个本地静态服务器。直接双击 HTML（`file://` 协议）打开时，无后缀的站内链接不会跳转：

```bash
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000
```

### 部署

- 推送到 `main` 分支，Cloudflare Pages 自动发布
- Cloudflare 构建命令为空操作（`exit 0`），**不会**在云端跑 `npm install` 或构建；`app.css` 必须在本地构建并随代码一起提交
- `node_modules` 不进仓库

## 一些约定（都很松）

- **新增工具**：页面放独立目录（`xxx/index.html`），并在 `common.js` 的 `XYZ.TOOLS` 里注册
- **双语文案**：各页自带翻译字典，文案键挂 `data-i18n` / `data-i18n-placeholder`
- **样式分工**：`theme.css` 放中性色板和组件变量；Tailwind 类写在 HTML / JS 里；新增色板要同步 `tailwind.config.js`
- **改了 class 名**：必须重新跑 `npm run build:css` 并提交 `assets/app.css`，否则新类名不会出现在静态 CSS 中，页面表现为"改了 class 没效果"
- **类名写完整字符串**：新增 HTML / JS 代码时避免 `text-${color}-500` 这类动态拼接写法，否则 Tailwind 构建时扫描不到对应类名
- 合规页、`sitemap.xml`、`robots.txt`、canonical、OG 图随页面一起维护

## 备注

- 模型价格为编辑性估算，实际费用以各厂商官方账单为准
- 分词器为离线本地包，不调用外部 API
- 站点统计暂未接入

## 后续想加什么

随手记，不设限：

- [ ] 更多小工具 / 实验产品
- [ ] 中文场景下的跨境生活成本内容
- [ ] 其他想到的小想法

> （注：部分内容由豆包 AI 生成）