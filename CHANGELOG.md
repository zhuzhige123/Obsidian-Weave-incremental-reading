# Changelog

Weave Incremental Reading 的用户向版本更新说明。安装或升级后可在 [Releases](https://github.com/zhuzhige123/Obsidian-Weave-incremental-reading/releases) 查看对应版本详情。

## [0.7.0] - 2026-12-03

# Weave Incremental Reading 0.7.0

## 优化

- 优化：冷启动优先用缓存壳展示日程，后台再补齐完整数据，缩短首屏等待
- 优化：日程索引改为瘦条目，首屏按需读取阅读点，减轻大量阅读点时的加载压力
- 优化：运行时只扫描规范专题目录，散落专题文件改由数据管理处理
- 优化：阅读点批量写入后的缓存刷新更准确，减少多余的全量重算

## 修复

- 修复：切换专题时不再因全库热力与专题列表口径不一致而长时间停在「正在准备今日阅读」
- 修复：数据管理删除专题后，阅读材料列表立即清空，无需重启
- 修复：从材料列表移除阅读点时，同步清理源 Markdown 中对应的 `^IR-…` 块锚点
- 修复：优先级徽章不再出现浮点噪声（如 `P6.199999999999999`）

---

# Weave Incremental Reading 0.7.0

## Improved

- Improved: Cold start shows the calendar from a cache shell first, then fills in full data in the background for a faster first paint
- Improved: Schedule index uses lean entries and loads reading points on demand, reducing load pressure with large libraries
- Improved: Runtime scans only the canonical topic folder; scattered topic files are handled in data management
- Improved: Cache invalidation after batch reading-point writes is more precise, avoiding unnecessary full recomputes

## Fixed

- Fixed: Switching topics no longer stays on “Preparing today’s reading list” because of mismatched all-library heat vs topic-scoped lists
- Fixed: After deleting topics in data management, the reading-material list clears immediately without a restart
- Fixed: Removing a reading point from the material list also clears its matching `^IR-…` block anchor in the source Markdown
- Fixed: Priority badges no longer show floating-point noise (e.g. `P6.199999999999999`)

---

## [0.6.9] - 2026-12-02

# Weave Incremental Reading 0.6.9

## 优化

- 优化：「整理今日积压」按日容量把超额项分散到未来最多 30 天，仍超出的进入待放出，并与月历今日列表口径对齐
- 优化：数据管理专题表显示占用大小，并支持在系统中定位文件夹与确认删除
- 优化：缺少 Weave Reader 时给出安装提示，避免难以理解的 URI 报错
- 优化：源文件缺失并选择移除后更快关闭弹窗

---

# Weave Incremental Reading 0.6.9

## Improved

- Improved: “Rebalance today’s backlog” spreads excess items across up to 30 future days by daily capacity, sends the rest to pending release, and aligns with the calendar today-list membership
- Improved: Data management topic table shows folder size, and supports revealing the folder in the system and confirmed delete
- Improved: Missing Weave Reader shows an install hint instead of a cryptic URI error
- Improved: Closing the missing-source remove dialog is faster after choosing remove

---

## [0.6.8] - 2026-12-02

# Weave Incremental Reading 0.6.8

## 优化

- 优化：专题文件仅在内容实际变化时写入，减少 Easy Sync、Obsidian Sync 等云同步的无意义冲突
- 优化：标签组同步不再无故改写未变化的专题文件

## 修复

- 修复：云同步留下的专题冲突副本可按阅读点自动合并，减少整文件二选一

---

# Weave Incremental Reading 0.6.8

## Improved

- Improved: Topic files are written only when content actually changes, reducing false conflicts in Easy Sync, Obsidian Sync, and similar tools
- Improved: Tag-group sync no longer rewrites unchanged topic files

## Fixed

- Fixed: Cloud-sync conflict copies of topic files can be auto-merged by reading point, reducing whole-file keep-local / keep-cloud choices

---

## [0.6.7] - 2026-11-29

# Weave Incremental Reading 0.6.7

## 新增

- 新增：段落工作台随机漫游（可按入口范围或全库抽取未出现过的段落）
- 新增：段落漫游范围高级设置（包含 / 排除文件夹）

## 优化

- 优化：插件启用与多语言加载速度
- 优化：日程策略与负荷调节相关设置

## 调整

- 调整：段落工作台改为模态工作流，更易从日程与文件入口打开

---

# Weave Incremental Reading 0.6.7

## Added

- Added: Paragraph workbench random roam (draw unseen paragraphs in entry scope or whole vault)
- Added: Advanced roam scope settings (include / exclude folders)

## Improved

- Improved: Plugin startup and locale loading speed
- Improved: Scheduling strategy and load-tuning settings

## Changed

- Changed: Paragraph workbench opens as a modal workflow from schedule and file entries

---

## [0.6.4] - 2026-11-26

# Weave Incremental Reading 0.6.4

## 新增

- 新增：高级功能预览弹层标题栏可直接打开「购买永久授权码」（微信/支付宝、国际支付、社区宣传兑换）

## 优化

- 优化：云端业务校验失败后保留激活码与邮箱，回到激活表单时自动预填
- 优化：网络失败不计入激活防刷次数，断网时仍可走离线激活
- 优化：英文界面补齐购买菜单等授权相关文案

---

# Weave Incremental Reading 0.6.4

## Added

- Added: Purchase lifetime license entry in the premium feature preview header (WeChat/Alipay, international payment, community promo)

## Improved

- Improved: After a cloud business validation failure, activation code and email are kept and prefilled in the activation form
- Improved: Network failures no longer count toward activation rate limits, so offline activation stays usable
- Improved: English UI completes purchase-menu and related license copy

---

## [0.6.3] - 2026-11-23

# Weave Incremental Reading 0.6.3

## 新增

- 新增：添加到增量阅读时可选择优先级（四档快捷 + 0–10 滑条），创建时写入阅读点

## 调整

- 调整：连续阅读、批量操作，以及实时预览 / 阅读点类型 / 隐藏今日已完成，划为高级功能
- 调整：数据管理专题列不再显示内部 `deck-…` ID，只保留可读专题名

---

# Weave Incremental Reading 0.6.3

## Added

- Added: Priority picker in Add to incremental reading (four presets + 0–10 slider), written when the point is created

## Changed

- Changed: Continuous reading, batch operations, and list options (live preview / type labels / hide today’s completed) are premium
- Changed: Data management topic column no longer shows internal `deck-…` IDs—readable topic names only

---

## [0.6.1] - 2026-11-13

## 优化

- 优化：段落工作台选择「强化 / 正常 / 放缓 / 推迟」后自动进入下一段；优先级仍只改属性、不切段
- 优化：推进 / 推迟 / 归档 / 调度支持最多 3 步撤销，可回到原段并恢复调度

## 修复

- 修复：整理今日积压会打乱导入顺序的问题；有序列材料优先保留靠前未读，靠后先移入待放出，放出时不跳号
- 修复：段落工作台字号滑条不生效
- 修复：段落工作台内容区 / 编辑态顶部首行被截断

---

## Improved

- Improved: Choosing Intensive / Normal / Slow / Postpone in the paragraph workbench now advances to the next segment; priority still only changes the attribute
- Improved: Advance / Postpone / Archive / Schedule support up to 3 undo steps, restoring the prior segment and schedule

## Fixed

- Fixed: Rebalancing today’s backlog no longer scrambles import order; sequenced materials keep earlier unread items today, park later ones first, and re-admit without skipping ahead
- Fixed: Paragraph workbench font-size slider not applying
- Fixed: First line clipped at the top of the paragraph workbench content / edit view

---

## [0.6.0] - 2026-10-28

## 新增

- 新增：段落阅读工作台改为可拖动、调整大小的模态窗，支持钉住背后桌面、模态全屏，并保留库内快捷键
- 新增：段落工作台正式接入阅读点：可添加当前块、同步专题归属，并写入延后 / 归档 / 优先级与调度
- 新增：材料列表点击带 `#^块ID` 的 Markdown 阅读点时，可默认用段落工作台打开并定位到该段（可在「界面与阅读偏好」关闭）
- 新增：跨文件随机漫游，在范围内抽取 Markdown 段落预览；不会自动加入增量阅读
- 新增：文件列表右键可在段落阅读台打开笔记，或从该文件夹开始随机漫游
- 新增：漫游时「下一则」继续随机，「上一则」可返回最近最多 5 则
- 新增：设置中可配置随机漫游的包含 / 排除文件夹

## 优化

- 优化：段落台调度改为与材料列表一致的「强化 / 正常 / 放缓 / 推迟」，并同步当日完成进度
- 优化：设置分页改为「通用 / 调度 / 标签组 / 授权 / 关于」，分组与命名更清晰
- 优化：通用页「界面与阅读偏好」合并语言、高级功能预览、Markdown 聚焦阅读，以及材料列表打开段落工作台的开关
- 优化：调度页将开关类设置前置、调度参数置底；未激活时优先展示可改的参数与负荷选项
- 优化：标签组页始终可见，Markdown 标签 YAML 同步可免费调整；标签组管理仍可按授权锁定
- 优化：Obsidian 设置搜索可跳到对应分页
- 优化：高级功能锁定卡片增加「前往激活授权」入口，若干调度文案更易理解
- 优化：段落台优先级与调度改为浮层，避免撑开工具栏布局

## 调整

- 调整：段落阅读工作台与随机漫游范围设置划为高级功能；未激活时相关入口会提示授权
- 调整：分析图表入口与「活跃趋势」标签页改为基础功能；「数量变化 / 调度时机 / 优先级矩阵 / 未来负荷」仍为高级功能
- 调整：负荷回拉调参与 Markdown 块聚焦模式保持为基础功能
- 调整：「推进下一段」仅对已加入增量阅读的段落可用，并按「正常」调度后进入下一段；未加入时请用「下一则」浏览
- 调整：Canvas / 书籍 / 网页阅读点仍走原生打开与溯源定位，不默认进入段落工作台
- 调整：设置页不再展示数据管理入口（数据管理功能仍保留，可通过既有命令等方式打开）
- 调整：段落阅读工作台不再标为实验设计
- 调整：移除「处理流 / 阅读列表」调度策略选择；统一为通用默认节奏（约 1/3/7 天），升级自动迁移；后续由算法、日历操作与相关设置共同决定

## 移除

- 移除：统计分析页「重点母文档」列表
- 移除：月历背景墙功能及相关高级入口

---

## Added

- Added: Paragraph workbench opens as a draggable, resizable modal with pin-behind-desktop, modal maximize, and vault hotkeys kept working
- Added: Paragraph workbench formally binds reading points—add the current block, sync topic affiliation, and write postpone / archive / priority / schedule
- Added: Materials-list clicks on Markdown reading points with a `#^blockId` can open the paragraph workbench at that segment (toggle in Interface & reading preferences)
- Added: Cross-file random roam samples Markdown paragraphs in scope for preview; never auto-adds to incremental reading
- Added: File-explorer context menu opens a note in the paragraph workbench, or starts random roam from a folder
- Added: While roaming, Next keeps jumping randomly; Previous returns through up to 5 recent stops
- Added: Settings for include / exclude folders used by random roam

## Improved

- Improved: Workbench scheduling matches the materials list (Intensive / Normal / Slow / Postpone) and syncs today’s completion progress
- Improved: Settings tabs are now General / Scheduling / Tag groups / License / About, with clearer grouping and names
- Improved: General “Interface & reading preferences” merges language, premium preview, Markdown focused reading, and the materials-list → workbench open toggle
- Improved: Scheduling puts toggle-based options first and parameters last; free users see editable budget/load options before locked cards
- Improved: Tag groups tab is always available—Markdown tag YAML sync stays free; tag-group manager can still be license-locked
- Improved: Obsidian settings search jumps to the matching settings tab
- Improved: Locked premium cards include an “Open license settings” action; several scheduling labels are easier to understand
- Improved: Priority and schedule controls in the paragraph workbench use floating panels so the toolbar no longer stretches

## Changed

- Changed: Paragraph workbench and random-roam scope settings are premium; unlicensed use shows the activation preview
- Changed: Analytics entry and the Activity trend tab are free; Quantity / Timing / Priority matrix / Future load tabs remain premium
- Changed: Load-tuning knobs and Markdown block focus mode stay free
- Changed: “Advance” is enabled only for paragraphs already in incremental reading; it applies Normal schedule then moves on—use Next to browse unbound paragraphs
- Changed: Canvas, book, and web reading points still open via native resume/focus; they do not default into the paragraph workbench
- Changed: Data management entry is removed from Settings (the feature remains available via existing commands)
- Changed: Paragraph workbench is no longer marked experimental
- Changed: Removed the Processing / Reading-list scheduling strategy picker; everyone uses the universal default rhythm (~1/3/7 days) with automatic upgrade migration; further pacing comes from the algorithm, calendar actions, and related settings

## Removed

- Removed: Analytics “Top parent documents” list
- Removed: Calendar background wall feature and its premium entry

## [0.5.39] - 2026-10-25

## 修复

- 修复：手机侧栏月历功能栏改为与文件列表相同的 leaf 级 `.nav-header` 结构，底部显示并跟随官方主题规则；阅读材料列表可正常滑动

---

## Fixed

- Fixed: Phone sidebar calendar toolbar now uses the same leaf-level `.nav-header` as file explorer (bottom placement follows Obsidian/themes); reading list scroll works again

## [0.5.38] - 2026-10-21

## 新增

- 新增：月历标题旁的专题名可点击切换，支持显示全部或其它专题

## 修复

- 修复：归档、搁置、恢复与移除阅读点统一走同一调度写入路径，避免状态落盘不一致或列表短暂残留
- 修复：归档后阅读材料列表能立即按隐藏规则更新，不再短暂显示已归档项

---

## Added

- Added: Click the topic chip next to the calendar title to switch filters (all topics or another topic)

## Fixed

- Fixed: Archive, suspend, resume, and remove now share one schedule write path, avoiding inconsistent persistence and brief list leftovers
- Fixed: After archiving, the reading list updates hide rules immediately so archived items no longer linger

## [0.5.26] - 2026-07-28

本次 **Weave Incremental Reading v0.5.26** 更新优化体验若干项，修复问题若干项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【段落阅读工作台】

- **修复：** 为获取原生编辑器而创建的临时文件，现固定写入可配置的增量阅读数据文件夹下的 `editor/` 目录，不再落在源笔记旁边；你在设置中更改数据父文件夹后，临时文件也会跟随新路径。

### 【月历与专题】

- **修复：** 导入或新建专题后，月历侧栏会立即刷新专题目录，避免搜索/列表里暂时看不到新专题。
- **修复：** 归档或搁置阅读点后，该项会立刻从当日材料列表中消失，不再短暂残留。
- **修复：** 打开 `.irdeck` 专题与旧焦点页签跳转时更稳妥，代理页签会可靠关闭；专题无法解析时回退到通用日历，而不是卡住。

### 【订阅与调度】

- **修复：** 「添加到今天」会把新材料钉在今天；只有「按算法正常调度」才会按视野天数均摊 due，避免误把「今天」材料摊到后面几天。

### 【归档与数据】

- **新增：** 归档 Markdown 阅读点时，会在源笔记 YAML `tags` 中幂等写入 `we_已归档`，方便你在库中筛选；PDF / EPUB 等非 Markdown 源不受影响。
- **修复：** 专题索引在导入竞态或 vault 枚举滞后时更稳健，减少新建专题短暂从目录中消失的情况。

### 【设置】

- **优化：** 独立设置页中语言、高级功能预览等控件改为更紧凑的分组布局，与 Obsidian 设置观感更一致。

### 【给升级用户的说明】

常规升级即可。若曾在笔记旁看到过 `weave-editor-*.md` 临时文件，可自行删除；之后它们只会生成在增量阅读数据文件夹内。

---

## [0.5.25] - 2026-07-23

本次 **Weave Incremental Reading v0.5.25** 更新优化体验 1 项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【阅读分析】

- **优化：** 预测负荷图表改为固定可视窗口（桌面约 14 天、手机约 7 天），完整时间范围仍由上方天数选择决定；超出可视窗口时可横向滚动查看，滚动位置在重绘时尽量保持，滚轮不再误改选中天数。

### 【给升级用户的说明】

常规升级即可。打开阅读分析 → 预测负荷即可体验新的横向浏览方式。

---

## [0.5.24] - 2026-07-23

本次 **Weave Incremental Reading v0.5.24** 更新优化体验若干项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【设置】

- **优化：** 语言、高级功能预览、调度开关与滑条、下拉与文本字段改为更贴近 Obsidian 原生设置控件，设置搜索与主题兼容性更好。
- **优化：** 基础设置中的数据管理入口改为原生设置按钮样式。

### 【弹窗与多窗口】

- **优化：** 浮动菜单、可调整大小模态窗、日历弹层等临时 DOM 与事件监听统一挂到当前活动文档，弹出窗口场景更稳定。

### 【给升级用户的说明】

常规升级即可。设置外观可能随主题略有变化，功能与数据路径不变。

---

## [0.5.23] - 2026-07-22

本次 **Weave Incremental Reading v0.5.23** 更新修复问题 1 项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【订阅文件夹】

- **修复：** 订阅文件夹现在只会自动添加 Markdown（`.md`）笔记；图片等附件不会再被误当成阅读点出现在月历阅读材料列表。升级后启动时也会自动清理历史上误加的非 Markdown 订阅项。

### 【给升级用户的说明】

常规升级即可。若此前订阅文件夹里混有图片并已出现在月历中，重启 Obsidian 后这些误加项会自动消失。

---

## [0.5.22] - 2026-07-21

本次 **Weave Incremental Reading v0.5.22** 更新新增功能 2 项，优化体验 2 项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【父阅读点】

- **新增：** 月历阅读材料右键菜单现可「选择 / 更换父阅读点」；候选仅包含已加入增量阅读的材料。父阅读点存在时，列表会显示子点完成度百分比；启用连续阅读后，子阅读点会以树形挂在父点下方展开。

### 【阅读点详情】

- **新增：** 查看模态窗增加制卡数量与关联 Markdown 笔记数量统计，便于一眼看到该阅读点的产出与笔记关联情况。

### 【父阅读点交互】

- **优化：** 父阅读点的查看与更换集中在右键菜单与查看模态窗，列表行内不再单独展示父点，避免误当成子点层级；选择器按路径 / 书名 / 网页标题展示，减少重复文件名干扰。

### 【给升级用户的说明】

常规升级即可。可在月历材料列表对某一阅读点右键设置父阅读点；需要看整棵子树时，打开「连续阅读」即可。

---

## [0.5.21] - 2026-07-17

本次 **Weave Incremental Reading v0.5.21** 更新修复问题 1 项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【增量阅读日历】

- **修复：** 修复了完成阅读点后，月历阅读材料列表有概率间歇性残缺（未完成项暂时消失、稍后又只剩部分条目）的问题。后台 reconcile / 不完整 hydrate 不再用子集冲掉当日完整队列。

### 【给升级用户的说明】

常规升级即可。打开 **增量阅读日历**，完成安排后当日列表应保持完整可见。

---

## [0.5.20] - 2026-07-17

本次 **Weave Incremental Reading v0.5.20** 更新新增功能 2 项，优化体验 2 项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【界面语言】

- **新增：** 插件界面现已支持日语、韩语、繁体中文与俄语；可在设置中切换，也可跟随 Obsidian 语言自动选用。

### 【阅读目标】

- **新增：** 设置中增加「阅读目标」选项，可指定收件箱专题，并配置新建阅读点时是否默认落为笔记承载。

### 【数据路径】

- **优化：** 从旧版 Weave 共用目录布局升级时，会自动迁移到独立增量阅读数据根目录，减少与主插件路径纠缠。

### 【材料导入】

- **优化：** 多文件批量导入时，阅读点顺序会按整批统一编排，正序分散更符合导入列表顺序。

### 【给升级用户的说明】

常规升级即可。若你曾使用旧版共用数据路径，首次启动后数据会自动迁到独立目录；界面语言可在 **设置 → 关于 / 语言** 中调整。

---

## [0.5.19] - 2026-07-16

本次 **Weave Incremental Reading v0.5.19** 更新新增功能 1 项，优化体验 1 项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【教程与说明】

- **新增：** 增量阅读现已提供与 Weave 系列同款的多标签教程浮窗，覆盖入门概览、添加阅读点、材料导入、来源与溯源、数据与路径，以及 Weave 三款插件的分工说明；并补充连续阅读、关联笔记、标签组（完善中）、订阅文件夹等能力说明。可从日历顶部帮助按钮、「更多」菜单、命令面板「打开增量阅读教程」，或 **设置 → 关于 → 打开完整教程** 进入；首次打开日历时也会引导一次，并可选择不再显示。

### 【教程浮窗】

- **优化：** 修复了标签页过多时最右侧名称被裁切、无法横向滚动看全的问题；标签栏现已支持可见的横向滚动条。

### 【给升级用户的说明】

常规升级即可。打开 **增量阅读日历**，点顶部帮助图标即可浏览完整教程；若曾关闭「不再显示」，仍可从菜单、命令或设置关于页再次打开。

---

## [0.5.18] - 2026-07-16

本次 **Weave Incremental Reading v0.5.18** 更新修复问题 7 项，优化体验 3 项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【增量阅读日历】

- **修复：** 修复了完成某个阅读点后，月历阅读材料列表有概率只剩已完成项、未完成项暂时消失的问题。现在完成安排后会保留当日完整队列，无需关闭再打开月历。

- **优化：** 活跃日列表改为以当日全日队列为唯一展示来源；历史日仍用已完成记录回看，刷新更稳定。

### 【增量阅读搜索】

- **修复：** 修复了日历搜索里按「创建时间」筛选（例如「今天」）却找不到当天新加阅读点的问题。现在会按每个阅读点自己的添加时间筛选，而不再误用源笔记或源文件的创建时间。

- **修复：** 修复了「文件夹」筛选只写入查询、实际不生效的问题；现在会按来源路径前缀正确匹配与排除。

- **修复：** 修复了优先级筛选无法识别 `2.5` 这类小数优先级的问题。

- **修复：** 修复了「逾期」筛选把今天到期的阅读点也算进去的问题；`>` / `<` 日期运算符现已按「晚于 / 早于」不含当天解释。

- **修复：** 修复了标签筛选常搜不到结果的问题：搜索时会为当月可见阅读点预加载标签；标签匹配改为精确匹配，避免短词误伤。

- **修复：** 修复了 `-state:` / `-folder:` 等排除条件被误当成正向条件解析的问题。

- **优化：** 「今天」「本周」「今年」等日期快捷选项与月历统一按本地日期计算。

- **优化：** 清理了卡片搜索遗留的无效筛选项解析，状态建议列表改为增量阅读真实状态。

### 【给升级用户的说明】

常规升级即可。打开 **增量阅读日历** 完成阅读点后，未完成项应持续可见；搜索框可用创建时间、文件夹、标签、优先级、状态等匹配属性交叉筛选。

---

## [0.5.14] - 2026-07-10

本次 **Weave Incremental Reading v0.5.14** 更新新增功能 4 项，优化体验 2 项。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【阅读分析】

- **新增：** 阅读统计现已按材料类型（Markdown、Canvas、EPUB、PDF、网页链接等）展示组成比例，帮助你看清当前阅读结构。

- **新增：** 「活动概览」页增加文档数与阅读时长的双环图、各类型完成效率表，以及阅读量 Top 5 材料列表。

- **新增：** 「数量变化」页按材料类型绘制累计曲线，并保留总体趋势线，便于对比不同类型材料的积累节奏。

- **新增：** 「调度时机」与「未来负荷」页以堆叠柱状图展示各类型占比；未来负荷仍保留预计阅读分钟数折线。

- **优化：** 移除活动页重复的汇总范围说明，界面更简洁。

### 【增量阅读日历】

- **优化：** 日历侧栏工具栏与样式调整，阅读日历与 Obsidian 原生界面更一致。

### 【给升级用户的说明】

打开 **增量阅读日历 → 分析**，即可在「活动概览」「数量变化」「调度时机」「未来负荷」各页查看新的材料类型维度。无需额外设置或数据迁移。

## [0.5.13] - 2026-07-10

本次 **Weave Incremental Reading v0.5.13** 更新优化体验 2 项，修复问题若干。最低 Obsidian 版本要求仍为 **1.8.7**。

### 【增量阅读日历】

- **优化：** 日历侧栏拆分为更清晰的子组件结构，月视图、搜索与调度菜单交互更稳定。

- **优化：** 清理社区审核相关的代码规范问题，为后续开源发布做准备。

### 【给升级用户的说明】

常规升级即可，阅读数据与调度记录不受影响。
