# xyzstudio

**个人小工具站**，中英双语，免费在线使用。想到什么就做什么，持续实验、持续上新。

- 🌐 在线访问：<https://xyzstudio.cc>
- 📦 仓库：`yvonne-ym/xyz-site`
- 🔌 纯静态，无后端、无需注册、无广告

---

## 工具

| 工具 | 用途 | 入口 |
|---|---|---|
| **LLM Token 成本计算器** | 输入文本实时算 token 数和 API 成本，横向对比 16 个主流模型（OpenAI / Anthropic / Google / DeepSeek / Zhipu）的单次、日、月、年费用 | [打开 →](https://xyzstudio.cc/token-calculator/) |
| **城市生活成本与购买力换算** | 24 个城市的生活成本分档对比，面向数字游民和远程工作者的搬迁、旅居决策 | [打开 →](https://xyzstudio.cc/purchasing-power/) |

数据说明：Token 计算器按各模型对应编码分词（`o200k_base` / `cl100k_base`），分词库本地托管，断网可用估算兜底；城市价格数据经 Numbeo 人工核实，样本不足的城市标注为估算。

---

## 技术

纯静态站点，HTML + 原生 CSS / JS，无后端、无数据库、无服务端渲染。

- **样式**：Tailwind CSS v3 本地 CLI 构建，`assets/input.css` → `assets/app.css`
- **双语**：`common.js` 统一 i18n，文案挂 `data-i18n` / `data-i18n-placeholder`，语言偏好存 localStorage
- **部署**：GitHub `main` 分支自动发布到 Cloudflare Pages，云端不跑构建

## 目录结构

```
xyz-site/
├── index.html                  # 首页
├── 404.html
├── privacy.html                # 合规页
├── disclaimer.html
├── contact.html
├── robots.txt / sitemap.xml
├── package.json
├── tailwind.config.js
├── assets/
│   ├── theme.css               # 中性色板与组件样式（CSS 变量）
│   ├── input.css               # Tailwind 源入口
│   ├── app.css                 # Tailwind 构建产物（勿手改）
│   ├── common.js               # i18n、工具注册表、公共逻辑
│   ├── favicon.svg
│   ├── og-home.png / og-cover.png
│   └── lib/js-tiktoken.esm.js  # 本地托管分词器
├── token-calculator/
│   └── index.html
└── purchasing-power/
    ├── index.html
    └── js/  app.js / cities.js / engine.js
```

## 本地开发

**只看页面**不需要 Node；**改样式 / 加 Tailwind 类**需要 Node 18+（仅用于 CSS 构建）。

```bash
npm install         # 首次安装依赖
npm run build:css   # 重新构建 assets/app.css
npm run watch:css   # 监听改动，自动重建
```

本地预览建议起静态服务器（直接双击 HTML 走 `file://` 时，无后缀站内链接不会跳转）：

```bash
python3 -m http.server 8000   # 打开 http://localhost:8000
```

## 部署

推送到 `main` 分支，Cloudflare Pages 自动发布。Cloudflare 构建命令为空操作（`exit 0`），**不会**在云端跑 `npm install` 或构建，`app.css` 必须在本地构建并随代码一起提交。`node_modules` 不进仓库。

## 开发约定

- 新增工具放独立目录，并在 `common.js` 的 `XYZ.TOOLS` 里注册
- 双语文案挂 `data-i18n` / `data-i18n-placeholder`，各页自带翻译字典
- `theme.css` 管中性色板和组件变量，Tailwind 类写在 HTML / JS 里，新增色板同步 `tailwind.config.js`
- **改了 class 名必须重建并提交 `app.css`**，否则新类名不在静态 CSS 里，页面表现为"改了没效果"
- 类名写完整字符串，避免 `text-${color}-500` 这类动态拼接，否则 Tailwind 扫描不到
- 合规页、sitemap、robots、canonical、OG 图随页面一起维护

## 备注

模型价格为编辑性估算，实际费用以各厂商官方账单为准；分词器为离线本地包，不调用外部 API。
