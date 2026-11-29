# Google Drive 同步界面预览

在安装项目依赖的工作区运行以下命令。

```sh
npx playwright install chromium
npm run preview:drive
```

脚本从当前源码构建 C2Tab，并打开两个隔离的 Chromium 窗口。每个窗口都有相同的合成书签和独立的模拟云盘。第一个窗口已同步。第二个窗口通过替换模拟云盘里的文件触发暂停。关闭两个窗口即可退出。

- 在首页悬停云图标可查看状态，点击可查看 Google Drive 和上次云端更新时间。暂停时，时间下方有一个「恢复同步」按钮，点击会重新关联模拟云盘。只有 Google 返回的修改时间才会显示。
- 在设置中点击「断开」可查看浏览器原生确认框。取消后保留同步，确认后可在同一处再次连接。
- 运行 `npm run preview:drive -- --narrow` 可在模拟触屏的 360px 视口操作相同页面。轻点云图标即可打开详情。
- 运行 `npm run preview:drive -- --capture .audit/drive-preview` 可生成 1280px 和 360px 两套截图。打开输出目录中的 `index.html` 查看，图片下方附有从页面读取的悬停提示和原生确认文字。

页面的书签、同步会话和本地服务都使用临时数据。模拟 Drive 请求会在隔离的浏览器里完成。
