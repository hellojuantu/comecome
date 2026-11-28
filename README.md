
## COME COME

## 介绍
[COME COME](https://dock.xbarry.com) 是一款极简的网址导航工具，旨在为用户提供纯粹、简洁、高效的上网体验。

它充分保留了基础的网址导航功能，同时在设计上力求简洁，让用户能够以最快的速度找到所需的网站。

![index](https://raw.githubusercontent.com/hellojuantu/comecome/refs/heads/main/public/img/index.png?raw=true)

![settings](https://github.com/hellojuantu/comecome/blob/main/public/img/settings.png?raw=true)

## 功能
- 个性主题切换（月白、初春、瀚海、大漠）
- 网址自定义（鼠标拖动排序）
- 搜索引擎自定义（必应、谷歌、百度、搜狗、维基）
- 搜索词自动提示
- 导入、导出数据
- 夜间模式

- 210 个内置站点。中英文目录各选 144 个，默认跟随显示语言。日常的第一组是 AI 工具。切换来源会显示对应的整套目录，自定义目录单独保留。
- 使用自己的 WebDAV 做[加密云备份](docs/webdav-backup.md)。

## 开发

使用 Node.js 22.18 或更新的 22.x。依赖由 npm 和 `package-lock.json` 管理。运行 `npm ci` 安装依赖，运行 `npm run dev` 预览。提交前运行 `npm run check:architecture` 和 `npm run build`。 [架构图](docs/architecture/map.md)

浏览器验收使用生产构建。安装一次无头 Chromium（`npx playwright install --only-shell chromium`），构建后运行 `npm run check:browser`。

## 感谢
- 你的使用
- [Moon-Web-Start](https://github.com/jic999/moon-web-start)
- [0x3](https://0x3.com)

## 关于
一直想做一款极简风格的网址导航，本项目在 [Moon-Web-Start](https://github.com/jic999/moon-web-start) 的基础上做了大量的优化和补充，同时借鉴了 [0x3](https://0x3.com) 的风格。

如果您有任何问题、建议或反馈，我非常乐意听取。请随时联系我，感谢您的支持！
