# 进度

分支 `arch/entropy`。工作区是 `/Users/juantu/comecome-entropy`，不在主检出上改。

## 已落地

- 站点图标不再请求证书过期的 favicon 主机。页面宽度不超过窗口。
- 删掉没有调用方的屏幕断点、求闻百科搜索引擎，以及只为刷新列表而存在的随机数函数。
- 分类点击改为普通 `click`。刷新列表用递增序号。
- 核对过五个搜索解析器。返回结构不同，不合并。
- 编辑分组和站点的下标从站点存储挪到弹窗。树的增删改只在 `src/domain/site-tree.ts`。
- 站点区按 0x3 实测收成 1050 像素、六列各 158 像素。图标 20 像素，字号 16 像素，行高 36 像素，行距 16 像素，行与行起点相隔 52 像素。
- 编辑表单按目标直接赋值。同名键拷贝函数已删除。
- `/setting` 只保留首页子路由。独立的设置页面已删除。
- 出厂数据只从 `src/domain/preset.ts` 复制出来。设置合并不再改原始 JSON。
- 新分类、分组和网页的编号由站点树生成。只改名称不再清掉链接。
- 站点和设置的本地缓存共用同一个 JSON 解析。坏数据回退出厂内容。
- 设置模式只从设置存储读取。页面不再自己比较 `/setting`。
- 搜索地址只留在 `searchList`。引擎里没有调用方的 `target()` 和短码已删除。
- 界面反馈只保留消息。加载条、对话框和通知的提供者已删除。
- 首页外壳不再经过 `TheDoc`。窄屏 class 留在首页上。
- 色彩模式只通过 `toggleSiteStyle` 写入 `isDark`。旧拼写已替换。
- 640 像素的拖拽延迟判断留在拖拽里。单独的 `composables/app.ts` 已删除。
- 设置存储的 Pinia 名字改为 `setting`。选项表不再对外导出。
- 注释掉的启动代码、搜索日志和旧分组样式已删除。
- 依赖方向写入 `scripts/check-imports.mjs`。类型、领域、工具、存储、组合函数和页面不能反向依赖。
- 架构检查和生产构建写进 GitHub Actions。本地 `npm run build` 已通过。
- 搜索回调里的 `resposnse` 和联想关闭函数的错误拼写已改掉。
- 首页时钟只保留时分。没有 import 的 `solarlunar-es`、`default-passive-events` 和 `uuid` 已从依赖删除。
- 分组标题的色底只在设置页出现。这条规则和代码已经一致。
- 没有文件使用的 Vue JSX 插件和 `less` 已从构建里删除。
- 字母图标底色收进图标解析。`utils/commons.ts` 已删除。
- Uno 配置去掉没有调用方的 jsx 转换、指令转换、`btn` 和多行省略。`@iconify/utils` 已从直接依赖删除。
- 提交钩子只跑架构检查。会整库 `eslint --fix` 的 `lint-staged` 已删除。
- 页面宽度和站点图标来源写进架构检查。容器必须同时有 `w-1240` 和 `max-w-full`。

## 导航体验与数据边界

- 对照 0x3 的首页、目录编辑、设置和移动布局。另核对 Bonjourr、nightTab、Tabliss 和 Raindrop 的查找与定制方式。具体行为见[产品对照](navigation-study.md)。
- 出厂目录筛选为 210 个站点，保留原有 90 个地址与 ID。中文与国际目录各有 24 组、144 个站点。首页有日常、开发和设计三类，每类先显示六组，每组六个。日常第一组为 AI。
- 浏览与编辑共享目录模板。编辑路由按需加载拖拽和弹窗。偏好与编辑分开，偏好和书签都使用草稿，点击各自的保存按钮后才提交。书签编辑使用与首页相同的来源过滤。
- 浏览器缓存和 JSON 备份复用站点树解码。错误结构回退出厂目录，合法空目录和旧相对图标路径可以读回。导入和云端恢复先确认再替换数据。
- 主题、颜色模式和语言由保存的偏好派生。删除各路由手动刷新主题与强制重绘目录的代码。
- 架构检查覆盖目录去重、地区视图、合并满组、旧值和缓存格式。GitHub Actions 使用能执行 TypeScript 行为检查的 Node 22。

- Chrome 验证分类、分组、组内书签拖动以及跨组移动。保存前刷新会丢弃草稿，保存后刷新保持顺序。编辑一套地区目录时，另一套目录保留在同一个用户档案中。
- 中英文首屏各显示 36 个内置图标，使用 48,618 字节的本地图标集。出厂目录的 208 个域名都有经离线检查的本地图标。

## 独立目录来源

- 默认跟随界面语言。国际、中国大陆、自定义三种显式来源切换整套目录。首次选择自定义时，以当前目录为起点。编辑和备份恢复可更新已有自定义目录。
- 保留旧的 `cache` 键。旧「全部站点」选项迁移成「自定义」。备份可以独立恢复自定义目录和来源偏好。
- GitHub 链接移到设置顶部「关于」标签。

## 依赖安装

- 开发和 CI 共用 npm 与 `package-lock.json`。移除旧 pnpm 锁和 pnpm 专用配置后，干净安装、架构检查和生产构建均通过。

## 页面间距

- 移除了 `4px` 根字号覆盖。书签编辑弹窗改用 `0.5rem` 输入框间距和 `0.75rem` 按钮间距。在浏览器默认字号下分别为 8 和 12 像素。

## Settings and saved data

- Preferences and bookmarks keep separate drafts under one Settings entry. A shared action bar stays at the same screen edge on both tabs. The bookmark dialog applies edits to the draft. The action bar saves or cancels the draft.
- Touch dragging remains available on editor handles without selecting their labels. Bookmark dialog inputs use at least 16px on touch devices. The page still allows user zoom.
- An existing valid catalog without a source setting keeps its historical behavior on upgrade. Explicitly configured sources take precedence. Catalogs no longer merge groups based on names, IDs, or URL overlap.
- Bookmark URL and icon validation is shared by edits and reads. The current backup format rejects invalid preferences. The verified unversioned format still imports through its historical path.
- The search picker shows packaged icons or an initial. Validated settings no longer silently pick the first registry entry. The [product comparison](navigation-study.md) records the browser checks and public homepage samples.
