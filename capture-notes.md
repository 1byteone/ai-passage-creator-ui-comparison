# 拍摄记录

这批素材在运行中的 React 原型里录制。Playwright 使用隔离的 Chromium 会话和初始示例数据，等待页面就绪及字体加载后再采集。桌面使用 1440 × 900，手机使用 390 × 844、触控和移动视口模拟。WebP 静图由浏览器原始 PNG 无损转换，动图来自实录中的操作片段。

| 方案 | 路由 | 交互顺序 |
| --- | --- | --- |
| Coss UI | `/?kit=coss&page=documents` | 搜索 → 命中一篇 → 打开详情 |
| Align UI | `/?kit=align&page=home` | 切换待编辑稿件 → 核对预览 → 打开编辑器 |
| daisyUI | `/?kit=daisy&page=home` | 查看执行记录 → 展开失败原因 → 打开关联稿件 |
| HeroUI | `/?kit=heroui&page=projects` | 打开项目 → 切换全部文档 → 打开原稿 |

总览保留四套工作流，时长 36.5 秒。分段 MP4 与总览均为 H.264，使用简体中文字幕。封面由四张真实截图裁切排版，单张案例截图保留产品原始画面。

## 在本地原型复拍

以下命令在原型源码目录运行。使用已有依赖锁文件安装 Node.js 依赖，并安装 Playwright 的 Chromium。

```sh
npm ci
npx playwright install chromium
npm run dev
```

开发服务器就绪后，在另一个终端运行项目自带的录制脚本。脚本默认访问 `http://127.0.0.1:5180`。端口变化时，可用 `README_DEMO_URL` 指定实际地址。通过 `README_DEMO_OUTPUT` 指定独立输出目录，可以保留已有素材。

```sh
node scripts/capture-readme-demos.mjs
```
