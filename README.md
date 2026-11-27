# 灵犀智能写作 · 四套 UI 对照

同一批项目、文档和写作任务，分别用 Coss UI、Align UI、daisyUI 和 HeroUI 呈现。对照时可以看到，组件选择如何影响文档检索、稿件审阅、失败恢复和项目续写。

[![四套 UI 的真实浏览器画面。Coss UI 文档登记表、Align UI 稿件队列、daisyUI 执行记录、HeroUI 项目侧栏。](media/cover.png)](#四套-ui-实录)

[观看 36.5 秒总览（MP4）](media/overview.mp4) · [查看四方案同屏对照](media/comparison-desktop.webp) · [查看手机宽度下的 HeroUI](media/heroui-mobile.webp)

## 四套 UI 实录

每段视频使用初始示例数据录制，带简体中文字幕。点击截图可查看原尺寸。

### Coss UI · 文档登记表

在登记表中搜索文章，核对收窄后的结果，再打开命中文档的详情。搜索与结果表使用 Coss Registry 组件，详情使用 Base UI Dialog。

[![搜索命中一篇文章后，详情弹窗显示文档信息和编辑入口。](media/coss.png)](media/coss.png)

[观看完整操作（MP4）](media/coss.mp4) · [搜索动图](media/coss-preview.webp)

### Align UI · 稿件队列

切换待审阅稿件，右侧预览立即更新。从预览打开同一篇稿件继续编辑。输入框和按钮使用本地适配的 Align v1.2 组件。

[![稿件队列选中一篇草稿，右侧显示正文节选与编辑入口。](media/align.png)](media/align.png)

[观看完整操作（MP4）](media/align.mp4) · [预览切换动图](media/align-preview.webp)

### daisyUI · 执行记录

展开工作台中的失败记录，查看中止原因，再打开关联稿件。页签、状态与操作区域使用 daisyUI 组件类。

[![失败记录展开后显示缺少访谈样本的原因，以及打开关联文档的入口。](media/daisy.png)](media/daisy.png)

[观看完整操作（MP4）](media/daisy.mp4) · [展开记录动图](media/daisy-preview.webp)

### HeroUI · 项目续写

从项目卡片打开 HeroUI Drawer，在「待续写」与「全部文档」之间切换，再打开原稿。项目侧栏使用 HeroUI Card、Drawer 和 Tabs。

[![品牌内容中心打开项目侧栏，全部文档页签显示稿件列表。](media/heroui.png)](media/heroui.png)

[观看完整操作（MP4）](media/heroui.mp4) · [项目侧栏动图](media/heroui-preview.webp)

## 交互状态与窄屏

文档对照页支持在同一批稿件中搜索和筛选。表单示例可以看到必填校验和创建反馈。拍摄使用 Chromium，桌面视口为 1440 × 900，窄屏视口为 390 × 844。

| 页面 | 真实浏览器截图 |
| --- | --- |
| 文档对照 | [默认](media/comparison-desktop.webp) · [搜索聚焦](media/comparison-search.webp) · [筛选无结果](media/comparison-filter-empty.webp) |
| 创建表单 | [鼠标悬停](media/comparison-form-hover.webp) · [必填校验](media/comparison-form-error.webp) · [创建成功](media/comparison-form-success.webp) |
| 工作区 | [Coss UI 首页](media/coss-home.webp) · [画布拖拽](media/coss-canvas-drag.webp) · [执行详情](media/daisy-run-detail.webp) · [设置](media/settings-desktop.webp) |
| 窄屏 | [HeroUI 首页](media/heroui-mobile.webp) · [展开导航](media/heroui-mobile-navigation.webp) |

## 应用结构

四套界面共享 React + TypeScript 工作区、Tiptap 编辑器与浏览器 IndexedDB。写作向导调用本地确定性模拟生成，示例数据保存在浏览器中。

```mermaid
flowchart LR
    UI["Coss UI · Align UI · daisyUI · HeroUI"] --> App["React 工作区与创作向导"]
    App --> Editor["Tiptap 编辑器"]
    App --> Service["工作区服务"]
    Editor --> Service
    Service --> Store["Dexie / IndexedDB"]
    App --> Mock["Mock AI"]
```

当前公开仓库用于展示浏览器截图和录屏。可在 [拍摄记录](capture-notes.md) 查阅视口、示例数据和复拍说明。
