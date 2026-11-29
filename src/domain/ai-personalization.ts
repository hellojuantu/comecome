import type { Language } from '../types/setting'

export function personalizationPrompt(homeUrl: string, locale: Language): string {
  if (locale === 'zh-CN') {
    return `帮我把 ${homeUrl} 整理成个性化导航主页。

请用我授权的书签、常访问的网站，或我提供的网站列表来分类。如果无法访问来源，引导我一次性导出书签 HTML。只读我指定的来源，不读取密码、Cookie、Token 或无关文件。

如果你能使用这个网页的书签工具，请在同一浏览器打开主页，调用 list_bookmarks 读取现有目录，按网址去重，保留已有书签。按用途分组，用 add_bookmark 添加缺少的链接，用 organize_bookmarks 移动书签。每次写入使用最新 revision。若目录已变更，重新读取目录和位置再决定要做的修改。若只能交换文件，生成正确转义且无脚本的标准书签 HTML，我可在“设置 → 编辑书签 → 导入与整理”中导入。

完成后告诉我新增或移动了哪些网站，以及去哪里查看。等我确认满意后，再问是否需要定期更新和更新频率。只有我明确同意且客户端能按时访问同一目录和授权来源时，才创建定时任务。`
  }

  return `Personalize my navigation homepage at ${homeUrl}.

Group the bookmarks or frequently visited sites I authorize, or use a list I provide. If you cannot access those sources, help me export my bookmarks once as HTML. Read only the sources I specify. Exclude passwords, cookies, tokens, and unrelated files.

If your browser supports the page’s bookmark tools, open the homepage there and call list_bookmarks to read the current catalog. Match sites by URL and keep existing bookmarks. Group sites by purpose, add missing links with add_bookmark, and move bookmarks with organize_bookmarks. Use the latest revision for every write. On conflict, read the catalog and positions again before deciding what to change. If file exchange is the only option, generate an escaped, script-free standard bookmark HTML file for Settings → Edit bookmarks → Import & organize.

Tell me which sites you added or moved and where to view them. After I review and accept the result, ask whether I want recurring updates and how often. Schedule updates only with my explicit consent and only if the client can access the same catalog and authorized sources at the scheduled time.`
}
