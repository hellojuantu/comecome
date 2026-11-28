# ComeCome 架构图

ComeCome 是静态部署的 Vue 单页导航。浏览器保存目录和偏好，负责编辑、搜索和备份。用户可以指定自己的 WebDAV 服务来备份数据。项目自身没有应用服务器、账号或数据库。

## 入口与依赖

`index.html` 加载 `src/main.ts`，后者注册 Pinia 和 Vue Router。`/` 显示搜索与目录，`/setting` 显示偏好与备份，`/setting/bookmarks` 提供书签编辑。`/setting/about` 显示项目简介和源码链接。四条路径共享首页外壳。设置存储向页面提供路由状态。

```mermaid
flowchart TD
    App["main.ts · App.vue"] --> Router["router/index.ts · Vite Pages"]
    Router --> Home["pages/home"]
    Home --> Composables["composables"]
    Home --> Stores["stores"]
    Home --> Domain["domain"]
    Home --> Integrations["utils"]
    Composables --> Stores
    Stores --> Domain
    Stores --> Integrations
    Domain --> Types["types"]
    Domain --> Preset["preset.json · 仅从 domain/preset.ts 读取"]
    Integrations --> Types
```

| 模块 | 对外职责 |
| --- | --- |
| 页面和公共组件 | 首页显示搜索和目录。设置选择目录来源、修改偏好并管理备份。编辑器修改和排序目录。 |
| `stores/site.ts` | 公开当前分类、完整目录和按来源显示的目录。调用站点树写操作，并将更改保存到浏览器。 |
| `stores/setting.ts` | 归一化旧设置，保存偏好，并提供当前语言、目录来源和路由状态。 |
| `stores/modal.ts` | 跟踪正在编辑的对象、表单值和编辑操作。站点树修改由站点存储执行。 |
| `domain/preset.ts` 和 `domain/settings-merge.ts` | 发放出厂数据副本，为已有偏好补齐新增字段。 |
| `domain/site-tree.ts` 和 `domain/catalog.ts` | 管理站点树的解码与增删改、地区目录投影与旧目录读取。 |
| `domain/backup.ts` 和 `domain/stored-json.ts` | 解码用户备份与浏览器 JSON。备份先校验再替换当前数据。 |
| `utils/search-engine` 和 `utils/types/search.ts` | 搜索地址由引擎表定义，联想适配器解析各提供商的响应。 |
| `utils/favicon.ts` 和 `utils/cloud-backup.ts` | 前者解析图标来源，后者实现 WebDAV 加密备份传输及错误分类。 |
| `styles`、`components/AppProvider` 和 `uno.config.ts` | 提供 CSS 主题变量、页面基础样式和 UnoCSS 工具类。 |

`scripts/check-imports.mjs` 检查源码依赖方向与循环。领域代码接收数据，不直接读取浏览器、页面或 Pinia。网络适配器形成第三方服务边界。越层调用应先核实能力的所有者。工作树中的新增能力沿用现有模块放置。

## 状态和数据契约

| 状态 | 所有者 | 兼容性 |
| --- | --- | --- |
| 出厂书签和偏好 | `src/preset.json` 和 `domain/preset.ts` | 只读素材。调用方得到新副本。 |
| 用户目录 | 站点存储，浏览器键 `cache` | 内置来源从出厂书签读取。切换来源保留用户目录。编辑保存时更新自定义目录。缓存和备份复用站点树解码。破损缓存回退到出厂目录，合法的空目录保持为空。导入与重置经确认后可替换目录。 |
| 持久偏好 | 设置存储，浏览器键 `settings` | 页面草稿在用户保存后提交。旧 JSON 缺少新字段时补默认值，已有 `false` 保持原意。应用外壳从 `siteStyle` 派生当前明暗，只在自动模式下跟随系统。 |
| 当前分类、编辑对象、筛选和输入 | 站点存储、编辑存储和页面组件 | 与长久保存的目录分开。关闭页面后可重新计算。 |
| 本地备份 | JSON 字段 `version`、`data` 和 `settings` | 导出自定义目录和偏好。尚无自定义目录时导出空值，不包含最近使用记录或 WebDAV 凭证。 |
| WebDAV 备份 | 用户指定的资源及浏览器 Web Crypto | `ComeCome-v1` 封装。AES-GCM 数据经 PBKDF2 派生密钥保护。凭证和口令留在设置会话内。 |

## 外部边界与错误处理

- 搜索只有在用户提交时导航到所选引擎。联想在启用时按输入请求。没有适配器的引擎仍可提交搜索，过期的联想响应不参与显示。
- 出厂图标来自导入时生成的本地图标集。自定义图标优先使用用户填写的来源，也可以使用本地资源或图标服务。图标加载失败后的占位仍可打开站点。
- 备份使用用户提供的 WebDAV 文件地址。首次保存要求文件尚不存在。覆盖时校验现有备份的口令，并用强 ETag 防止设备之间覆盖。连接中断、文件不存在、认证失败和不能解密各有对应反馈。 [WebDAV 配置](../webdav-backup.md)
- 工程没有服务端权限、后台任务、远程日志或运行时环境变量。第三方搜索的返回格式及 WebDAV 请求是外部数据契约。浏览器存储和导入文件是两个数据入口。

## 构建和可执行约束

- 安装依赖用 `npm ci`，开发用 `npm run dev`，交付产物用 `npm run build` 写入 `dist/`。Vite 同时生成 Vue 组件和自动导入的类型声明。
- `npm run check:architecture` 执行模块依赖、出厂值、存储 JSON、站点树和目录检查。提交钩子和 GitHub Actions 都调用它。Vite 构建检查模块转换。CI 用 Chromium 验收生产构建，检查桌面六列、手机三列，以及目录切换后自定义书签的内容和顺序。
- 行为脚本直接导入 `.ts`，GitHub Actions 使用 Node 22。升级前的 Node v20.20.2 在 `scripts/check-site-tree.mjs` 报 `ERR_UNKNOWN_FILE_EXTENSION`，本机 Node v22.23.3 通过。默认移除 TypeScript 类型语法的运行时要求为 Node 22.18 或更新的兼容版本。 [Node.js TypeScript 文档](https://nodejs.org/docs/latest-v22.x/api/typescript.html#type-stripping)

## 已核对的治理项

| 检查范围 | 核对结果 | 收敛方向 |
| --- | --- | --- |
| 浏览器目录和导入文件 | 目录缓存曾只解析 JSON，而备份导入验证数据结构。语法正确的对象也会触发目录的数组方法报错。 | 两个入口已复用 `readSiteTree`，兼容旧字段及合法的空数组。 |
| 外观偏好的重复写入 | 旧版在 `siteStyle` 和 VueUse 中分别保存明暗偏好。用户显式选浅色后，系统切到深色会让界面变暗。 | 应用外壳现从 `settings.siteStyle` 派生明暗。Chrome 已验证显式设置优先，自动模式实时跟随系统。 |
| 联想适配器 | 百度、必应、谷歌、搜狗和维基返回结构不同。 | 保留各自解析，只让引擎表定义搜索目标，联想入口按能力工作。 |
| 架构检查 | `check-architecture.mjs` 用字面文本匹配部分历史实现。把无关的 `Date.now()` 显示代码放进基线源码会被判作新建 ID。 | 用行为测试验证 ID 的生成和兼容性。保留可解释的层级检查。已删除会误拦任意时间读取的 Date.now 文本匹配。 |
| 构建工具 | 开发和 GitHub Actions 共用 npm 和 `package-lock.json`。 | 用 `npm ci` 从锁文件安装并运行检查和构建。 |
| 页面样式 | 根字号由浏览器决定。书签编辑弹窗使用标准 `rem` 间距。 | 默认字号下，输入框上下间距为 8 像素，操作按钮间距为 12 像素。 |
| 监控和鉴权 | WebDAV 认证只由用户目标服务处理。项目没有自己的账户和后台服务。 | 无独立认证或服务端日志模块需要维护。 |

本文件记录当前模块边界。实现的取舍见[架构决策](decisions.md)，提交批次和验证见[进度](progress.md)，待办及决策见[任务池](tasks.md)。
