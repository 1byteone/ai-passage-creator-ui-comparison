# 四种 UI 方案的接入与核验

核验日期为 2026 年 11 月 23 日。版本为本工程锁定并用于构建的版本。

| 方案 | 来源及许可 | 已用组件 | 本地适配 |
| --- | --- | --- | --- |
| Coss UI | [官方注册表](https://coss.com/ui) · [MIT](https://github.com/cosscom/ui/blob/main/LICENSE) | Button、Input、Table | 下载 `button`、`input`、`table` 注册表组件。修改本地工具与 Spinner 导入路径，接入工作区主题变量。行为基础为 Base UI 1.9.0。 |
| Align UI | [开源输入组件](https://www.alignui.com/docs/v1.2/ui/input) · [开源按钮](https://www.alignui.com/docs/v1.2/ui/button) · [基础组件 MIT 许可](https://www.alignui.com/license) | Button、Input | 按 v1.2 源码适配项目使用的变体与输入插槽。按钮使用 Radix Slot 1.5.0，审阅队列布局由本项目实现。 |
| daisyUI 5.8.2 | [Tailwind 插件](https://daisyui.com/docs/install/) · [List](https://daisyui.com/components/list/) · MIT | `list`、`list-row`、`btn`、`input`、`select`、`badge` | Tailwind CSS 4.3.5，配置主题变量与列表密度。状态和文档操作由 React 与服务层处理。 |
| HeroUI 3.2.8 | [文档](https://heroui.com/docs/react) · Apache-2.0 | React 的 Card、Button、Input、Chip | 使用锁定包的组件类型和复合组件 API。Card 的标题、说明与页脚用于正式文档列表。 |

复制源码的许可保存在本目录中。检查了 Coss 与 Align 的官方源码交付方式，以及依赖中的 daisyUI 插件类和 HeroUI 组件类型。

`?view=compare` 的文档列表场景展示同一批工作区文档，统一搜索和状态过滤。对照页到正式文档页沿用四种文档布局，编辑器和服务层共用。创作表单场景供校验组件状态，并可进入实际向导。

以 TypeScript 生产构建和 Chromium Playwright 验收。测试包含对照页直达和刷新、搜索和筛选、真实编辑器入口、表单校验，以及四种正式文档页的分页和实体详情。构建大小为同一应用的合计结果，不能用于比较四个库的独立包大小。键盘或读屏全量审计仍待补充。
