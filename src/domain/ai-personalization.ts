import type { Language } from '../types/setting'

export function personalizationPrompt(homeUrl: string, locale: Language): string {
  if (locale === 'zh-CN') {
    return `请在我常用的浏览器中整理 C2Tab 书签（${homeUrl}）。只使用我指定或共享的现有 C2Tab 标签页。不要启动你自己的浏览器、临时配置或无痕窗口。

请用我授权的书签、常访问的网站，或我提供的网站列表来分类。如果无法访问来源，引导我一次性导出书签 HTML。只读我指定的来源，不读取密码、Cookie、Token 或无关文件。

如果我还没有共享标签页，请让我在常用浏览器中打开 C2Tab 首页并共享该标签页。如果无法访问这个标签页或其书签工具，直接使用下文的 HTML 导入方式。在我共享的 C2Tab 标签页中，调用 list_bookmarks 读取现有目录。按网址核对，保留已有书签，只用 add_bookmark 添加缺少的链接。按用途分组，用 organize_bookmarks 移动书签。每次写入使用最新 revision。若目录已变更，重新读取目录和位置再决定要做的修改。若只能交换文件，生成正确转义且无脚本的标准书签 HTML，我可在“设置 → 编辑书签 → 导入与整理”中导入。

完成后告诉我新增或移动了哪些网站，以及去哪里查看。等我确认满意后，再问是否需要定期更新和更新频率。只有我明确同意且客户端能按时访问同一目录和授权来源时，才创建定时任务。`
  }

  return `Organize my C2Tab bookmarks (${homeUrl}) in the browser profile I normally use. Work only in the existing C2Tab tab I identify or share. Do not launch your own browser, a temporary profile, or a private window.

Group the bookmarks or frequently visited sites I authorize, or use a list I provide. If you cannot access those sources, help me export my bookmarks once as HTML. Read only the sources I specify. Exclude passwords, cookies, tokens, and unrelated files.

If I have not shared a tab, ask me to open C2Tab in my usual browser and share that tab. If you cannot access that tab or its bookmark tools, use the HTML import option below. In the shared C2Tab tab, call list_bookmarks to read the current catalog. Match sites by URL and keep existing bookmarks. Group sites by purpose, add missing links with add_bookmark, and move bookmarks with organize_bookmarks. Use the latest revision for every write. On conflict, read the catalog and positions again before deciding what to change. If file exchange is the only option, generate an escaped, script-free standard bookmark HTML file for Settings → Edit bookmarks → Import & organize.

Tell me which sites you added or moved and where to view them. After I review and accept the result, ask whether I want recurring updates and how often. Schedule updates only with my explicit consent and only if the client can access the same catalog and authorized sources at the scheduled time.`
}
