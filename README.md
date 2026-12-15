# xyz-site

## Tailwind CSS 构建

本项目使用项目本地的 Tailwind CSS v3，将 `assets/input.css` 构建为全站共用的 `assets/app.css`。

首次安装依赖：

```sh
npm install
```

修改类名后重新构建：

```sh
npm run build:css
```

开发时可持续监听并自动重建：

```sh
npm run watch:css
```

任何新增或修改 class 名的改动，都必须重新执行 `npm run build:css`，并提交生成后的 `assets/app.css`。否则新类名不会出现在静态 CSS 中，页面将表现为“改了 class 没效果”。

新增 HTML 或 JavaScript 代码时，应使用完整类名，避免 `text-${color}-500` 这类动态拼接写法，以免 Tailwind 构建时无法扫描到类名。
