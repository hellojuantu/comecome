# 任务池

## 已完成

- 图标主机和页面宽度。
- 删除无调用方的断点、求闻百科引擎、随机 key 工具。补上 `npm run check:architecture`。
- 编辑表单按目标赋值。`/setting` 只留首页子路由。
- 出厂预设改为只读副本。`check:architecture` 会拒绝别的文件直接读 `preset.json`。
- 新记录编号收进站点树。只改名称不会清掉链接。
- 本地缓存的 JSON 解析收成一处。存储文件里不再直接 `JSON.parse`。
- 设置模式收成设置存储的 `isSetting`。页面不再自己比较路由。
- 搜索地址只留 `searchList`。无调用方的 `target()` 和短码已删除。
- 界面反馈只保留消息。无调用方的加载条、对话框和通知已删除。
- `TheDoc` 已收进首页。窄屏 `mobile-doc` 仍在。
- 无调用方的 `toggleDark` 和 `useSiteStyle` 已删除。色彩模式函数改为 `toggleSiteStyle`。
- 640 像素断点收进拖拽。`composables/app.ts` 已删除。
- 设置存储的 Pinia 名字改为 `setting`。选项表留在存储内部。
- 注释掉的启动代码、搜索日志和旧分组样式已删除。
- 依赖方向已有自动检查。循环依赖和反向依赖会被拒绝。
- 架构检查和生产构建进入 GitHub Actions。安装仍用 npm 锁。
- 搜索回调和联想关闭函数的错误拼写已改掉。
- 首页时钟只保留时分。无 import 的 `solarlunar-es`、`default-passive-events` 和 `uuid` 已删除。
- 没有文件使用的 Vue JSX 插件和 `less` 已删除。
- 字母图标底色收进 `favicon.ts`。`utils/commons.ts` 已删除。
- Uno 配置只保留在用的快捷类。没有调用方的指令转换已删除。`@iconify/utils` 不再是直接依赖。
- 提交钩子只跑架构检查。`lint-staged` 已删除。
- 页面宽度和站点图标来源已有防回归检查。

## 已核对、不再做

- 搜索解析器返回结构不同，不合并。
- 不整库 `eslint --fix`。现有报错里有 `==` 和排版，自动改写会碰到行为。
- 分组标题的灰色底只在设置页出现，平时和 0x3 一样是纯文字。

## 导航体验这一轮

- 完成独立偏好路由、编辑路由和首页按需加载。
- 完成按语言显示目录、独立保存自定义目录和可关闭横幅。
- 完成旧缓存与备份解码归一、主题状态归一和 Node 22 验证。

## 还值得做的

- 用真实行为检查逐步替代脚本里依赖旧源码字面文本的规则。保留依赖方向和数据边界检查。
- 将桌面六列、移动三列与偏好保存纳入持续的浏览器验收。当前使用独立 Chrome 会话验证这些行为。

## 待确认

- 是否把间距从根字号 `4px` 换回普通 rem。
- npm 锁和 pnpm 锁保留哪一个。pnpm 锁里还留着已删除的 `solarlunar-es`、`default-passive-events`、`uuid`、`less`、Vue JSX 插件、`@iconify/utils` 和 `lint-staged`。
