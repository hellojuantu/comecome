# 导航产品对照

## 0x3

在 Chrome 中实测首页和设置页。桌面每组六列，手机每组三列。书签名称单行，超出单元格时裁切。公开 CSS 在链接右侧使用细内阴影淡化尾部。1440 像素下 The New York Times 的链接高 36 像素。参考站的全球版有 144 个站点，中国大陆版有 288 个。语言可决定默认目录，点击 Save 才写入设置。满六项的分组隐藏新增入口。设置开关控制搜索联想、打开方式、图标、横幅和推广。对照期间没有看到可点击的推广条目。 [首页](https://0x3.com/) · [设置](https://0x3.com/setting) · [关于](https://0x3.com/about)

ComeCome 保留自己的配色和时钟。书签使用共享网格和单行渐淡文字。默认目录跟随语言，用户可手动选地区。中英文各分三个顶层分类，每类先展示六组，其余按需展开。手机分类横向滚动。自定义目录独立保存。没有自定义目录时，首次编辑从当前目录开始。拖拽和编辑的变化保存后才生效。原创首页横幅显示一个现有书签，可在设置中关闭。

## 其他产品

| 产品 | 观察 | ComeCome 的取舍 |
| --- | --- | --- |
| nightTab | Chrome 中可通过一个输入框搜网页或按名字和域名找书签。编辑有独立入口。 [在线演示](https://zombiefox.github.io/nightTab/) | 目录编辑独立。首页搜索保留网页搜索。 |
| Bonjourr | 屏蔽第三方请求后，时钟和设置仍能工作。书签可通过右键或长按编辑。 [在线演示](https://online.bonjourr.fr/) · [书签文档](https://bonjourr.fr/docs/widgets/quick-links/) | 文字和链接不等待第三方图标。浏览与编辑分开。 |
| Tabliss | 官方文档将搜索、快捷链接和背景列为独立选项。线上演示在本机未成功渲染。 [功能页](https://tabliss.io/) | 横幅有独立开关。 |
| Raindrop.io | 搜索从同一处进入。集合和筛选条件按需显示。 [搜索文档](https://help.raindrop.io/using-search) | 模式和来源选择留在偏好页。 |

0x3 的公开网页、CSS、JavaScript 和 Chrome 网络记录保存在仓库之外，供本地研究。ComeCome 页面与视觉资源在本项目独立实现。

日常的 AI 组各选六个。英文版覆盖通用助手、事实查找、资料笔记和模型社区。中文版包含常用中文助手及图片和视频创作入口。 [ChatGPT](https://chatgpt.com/) · [Gemini Notebook](https://notebook.google/) · [Hugging Face](https://huggingface.co/) · [DeepSeek](https://www.deepseek.com/) · [即梦 AI](https://jimeng.jianying.com/)

0x3 以单行裁切和右缘内阴影淡化链接末端。ComeCome 使用 CSS 遮罩渐淡文字。 [0x3 公开样式](https://0x3.com/css/app.6da5d30c.css)

## 目录补齐与分组

0x3 用来源选择切换语言目录、全球目录、中国大陆目录或自定义目录。编辑时把第七条书签从另一组拖入已经满六条的组，保存后仍在原分组里。ComeCome 也按来源切换整套目录。切换来源后仍可以选回上次保存的自定义目录。 [0x3 设置](https://0x3.com/setting)
