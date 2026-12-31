# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

落差扑克牌占卜 · Astro 6 + Tailwind v4 的全静态科普站(零框架运行时,交互全用原生 `<script>`)。完整架构、页面结构、内容集合/合成逻辑、设计系统见 @README.md(本文件不重复这些,只记 README 没有、或一旦缺失就会做错的操作要点)。

## 注释约定

注释只描述代码**当前**的行为与缘由;**不要添加过程性 / 历史性注释**(如「原先…现改为…」「为修复某 bug」「以前是 X」)。改动后顺手清掉演变叙述,让人和 AI 读到的永远是最终态、无歧义。

## 文案标点

网页文字一律用全角标点 `，。、：；？！（）`,引号用 `「」`(内层 `『』`),不用 `""` 或 `“”`;数字千分位 `1,000` 除外。代码注释不受此限。

## 命令与验证

- `npm run dev` —— 开发服务器 http://localhost:4321
- `npm run build` —— 产物到 `./dist/`。
- `npm run check` —— 上线前检查(`scripts/check.mjs`):先构建,再查成品页面的①标点(见「文案标点」)②每个字重要显示的字是否都在裁剪后的字体里③每页是否都有自己的分享预览图。**`git push` 时由 `.githooks/pre-push` 自动运行,不通过就中止推送**;有未提交的 `src/` 等改动时也会中止,因为检查结果会与推送内容不符。钩子在 `npm install` 时由 `prepare` 脚本启用(`git config core.hooksPath .githooks`),新克隆的仓库装完依赖即生效;需 Node ≥22.12,PATH 里的版本太旧时自动改用 nvm 默认版本。
- `npm run preview` —— 预览构建产物。**单卡页的叠加态开关是打包后的原生 module `<script>`,`file://` 双击不会执行(module 脚本受 CORS 限制)**,必须经 preview 或静态服务器访问。
- `npm run fonts` —— 字体子集化(`scripts/subset-fonts.mjs`):统计 `dist/` 渲染产物里**每个字重实际显示的字**(`scripts/rendered.mjs`,含四花色 / 组合浏览器点开后、解牌页选满三张后才出现的文字),从 `@fontsource` 源各裁各的 woff2 到 `src/assets/fonts/`(六个文件合计约 690KB;ASCII 与常用全角标点每个字重都带)。**流程:先 `npm run build` 出 dist → `npm run fonts` → 再 `npm run build` 让子集进产物;改文案 / 加卡 / 给文字换字族或字重后必须重跑**,漏跑时 `npm run check` 会列出缺少的字。字体须用类名或样式表声明,`rendered.mjs` 不分析行内 `style` 里的字体(遇到会报错)。文字符号(♥♠♦♣★❦→①+−×· 等)由同一脚本调 `scripts/subset-symbols.py` 合成 `symbols.woff2`(字体族 `Site Symbols`,排在 `--font-serif/--font-sans` 首位),否则各平台用系统字体兜底、大小不一,iOS 还可能变彩色 emoji。**同一符号全站只有一个字形,各处只改颜色与大小**:不给符号套 `#rough` 滤镜,加减号写 `+` `−`(U+2212),不用全角 `＋` `－`;**作用域样式里写字体一律用 `var(--font-serif)` / `var(--font-sans)`,勿写死字体名**;用了 `global.css` 里 `unicode-range` 之外的新符号要一并补上(正体、斜体两条 `@font-face` 都要改,脚本按它决定收哪些字)。需本机 Python 3 + `fonttools` + `brotli`;子集 woff2 已 commit,故 CI 的 `npm run build` 无需 python(Vite 把字体打包成带内容哈希的 `/_astro/*.woff2`,换字体即换地址,不受 CDN 旧缓存影响;**勿移回 `public/`**)。字体声明在 `global.css` 的 6 个 `@font-face`(`font-display:optional`)+ `BaseLayout` 首屏 preload 三个关键字重(`?url` 导入,须与 `@font-face` 指向同一文件)。
- **`npm run build` 三平台(含 Windows 本机)一致可跑**:`content.config.ts` 的 glob `base` 必须传 file URL(`new URL("./content/xxx/", import.meta.url)`)——这是 Astro 文档钦定的「absolute file URL」形态。**勿改回 `path.join(__dirname, …)` 绝对路径字符串**:Windows 上盘符 `C:` 会被 glob loader 的 `new URL(base, root)` 误判为 scheme、`fileURLToPath` 抛 "must be of scheme file"(Linux 以 `/` 开头侥幸不炸,故仅 Windows 受害)。

## 部署到 Cloudflare Workers(推送 `main` 即自动构建并上线)

**部署铁律:线上只由 Cloudflare Workers Builds 从 `main` 构建并部署。** 本地 `npm run build` 的产物(仅供验证与字体子集化)一律不得上线,也不在本机运行 `npx cf deploy`(`--dry-run` 除外)——要改线上内容,就改源码 → 推送到 `main` → 等构建成功。

https://cards.yusteven.com 由 Cloudflare Worker `yusteven-cards` 提供,只有静态资源、没有 Worker 脚本。它的行为由仓库里的三个文件决定:

- `cloudflare.config.ts` —— Worker 名、自定义域名、URL 形式(`drop-trailing-slash`:带尾斜杠的地址 307 跳到不带的)、404 用 `/404.html`。
- `public/_headers` —— 响应头,随构建进入 `dist/`;`/_astro/*` 设为缓存 1 分钟、1 天内先用旧的并在后台更新。**勿改成 `immutable` 永久缓存**:文件名虽带内容哈希,但响应头规则对 404 同样生效,刚部署完各节点同步的一两分钟里新文件可能短暂 404,会被访客的浏览器永久记住;其它路径用 Cloudflare 默认的 `max-age=0, must-revalidate`。
- `public/_redirects` —— 地址跳转:`/combinations` → `/suits#combos`。改动或删除已上线的页面地址时在此补一条。

Workers Builds 连接 GitHub 仓库 `334456777/cards-web`。以下设置存在 Cloudflare 上(控制台 → Workers & Pages → `yusteven-cards` → Settings → Builds),不在仓库里:

| 项 | 值 |
|---|---|
| 分支 | 只有 `main`;其它分支不构建,预览关闭 |
| 构建命令 | `npm run build` |
| 部署命令 | `npx cf deploy ./dist`(`cf` 用项目 `devDependencies` 的版本) |
| 根目录 | `/` |
| 触发范围 | 推送到 `main` 的任何提交,包括只改文档或 `cloudflare.config.ts` |

**推送到 `main` 就等于上线**,推送前会自动运行 `npm run check`(见「命令与验证」)。构建或部署失败时,线上保持原来的版本。

查看构建进度与日志(需 `npx cf auth whoami` 显示已登录,否则先 `npx cf auth login`):

```bash
npx cf workers scripts search --name yusteven-cards   # 取 Worker 的 id
npx cf builds list --worker <Worker id>               # 最近的构建
npx cf builds logs <build_uuid>                       # 某次构建的日志
npx cf builds create <Worker id> --branch main        # 不推送,手动重新构建并上线
```

- 日志报 `The build token selected for this build has been deleted or rolled`:构建令牌失效。在上述 Builds 设置的 API token 里新建或另选一个,再重新构建。
- 想先看会部署什么,本机构建后用 `npx cf deploy ./dist --dry-run`:只检查配置与文件,不碰线上。
- GitHub Actions(`.github/workflows/build.yml`)在推送 `main` 且命中其 `paths` 时另外构建一次,只作构建检查;它的 `dist` 工件不用于部署。

## 改东西在哪改

54 张单卡不各存一份,由 `花色面 × 数字面` 动态合成(引擎 `src/lib/cards.ts` 的 `buildDeck()`)。README 的「改东西在哪改」是概览,以下补它没细讲的:

- **某张牌的专属文字 / 特质** → `src/lib/cards.ts` 的 `OVERRIDES`,按 `key`(`hearts_3` / `joker_red`)补 `lede`/`synth`/`sup`;再补 `traits`/`merits`/`flaws`/`note`(均可选)驱动单卡页底部「优势 / 劣势」双栏(随叠加态一明一暗,四者全空则整块不出现)。缺色映射:**缺♠→红桃 · 缺♥→黑桃 · 缺♣→方块 · 缺♦→梅花**。已覆盖 A/2/3–7/J/Q/K(8/9 用 `note`、10 用 `traits`)。
- **同数字两两组合词条** → `src/lib/cards.ts` 的 `RANK_PAIRS`(A–9 全量,每阶 6 组、任一花色恰 3 组);单卡页只展示含本牌花色的那 3 组。
- **某花色 / 某数字的通用含义** → `src/content/suits|ranks/*.json`(schema 在 `src/content.config.ts`);**精选组合** → `src/content/combinations/*.json`。
- **解牌页** → 六步的分析规则、措辞与 HTML 都在 `src/lib/reading.ts`(纯函数,不碰 DOM),选牌、地址栏、偏向标记与问法提示在 `src/lib/readingPage.ts`(提示的判断规则是 `ASK`,文案在 `reading.astro` 的 `data-hint`,依据占卜守则「编程问题」一节),样式在 `src/pages/reading.astro` 的全局 `<style>`(以 `.rd` 限定)。规则依据是 `txt/扑克牌占卜.txt` 的解牌顺序与举例。用户输入的文字用系统字体(`--font-typed`),不用裁剪过的站内字体。**新增分支或文案后,要让 `sampleHands()` 里有牌面能走到它**——字体用字与标点检查只看这些牌面渲染出的内容。
- **教程与占卜守则的正文排版** → `src/styles/article.css`,两页共用:正文容器是 `.art`,块与块的间距只由 `.art > * + *` 给出,**块自身不写外边距**(写了会盖掉统一间距,相邻两块贴在一起)。按信息选结构:对照 / 矩阵用 `.tbl`,要点用 `.points`,名目用 `.kv`,推演用 `.flow`,步骤用 `.steps`,逐层用 `.layers`,抽牌举例用 `src/components/Tile.astro` 小牌面(虚线为隐藏牌);长段文字优先拆成这些结构,不要再堆 `.aside` 旁注。类名避开 Tailwind 工具类(如 `ring`)。带数据的文字放在页面 frontmatter 的数组里,花色上色用 `src/lib/suitText.ts`。
- **原文** → `txt/扑克牌占卜.txt`,由 `src/pages/original.txt.ts` 照原样输出到 `/original.txt`(入口在全站页脚);开头加的 UTF-8 标记(BOM)勿去掉,线上响应头不带编码,缺了中文会乱码。
- **占卜守则 / 起卦法** → `src/pages/divination.astro`(镜像 `tutorial.astro` 骨架);入口在 `BaseLayout.astro` 导航/页脚、`index.astro` 门户卡。
- **分享预览图** → `src/lib/og.ts`,每页一张 1200×630 PNG,构建时由 `src/pages/og/[name].png.ts` 生成到 `/og/<name>.png`,不进仓库。54 张单卡的图取自 `buildDeck()`,改文案即随之更新;**栏目页的图上文字与构图写在 `PAGES`,改页面标题时要同步,新增页面须补一项**(漏了构建会报错;404 沿用首页的图)。`og:image` 等标签在 `src/layouts/BaseLayout.astro`。
- **导航 / 页脚 / `#rough` 手绘滤镜** → `src/layouts/BaseLayout.astro`;**主题色与字体 token**(`text-coral`/`bg-paper-deep`/`border-line`…)→ `src/styles/global.css`。
- **页面外层容器统一用 `max-w-[1280px] mx-auto px-8`**(导航、页脚、`Divider`、各页面包屑 / 标题 / 正文一致,保证左缘对齐)。**新加的页沿用此模板**,勿用其它宽度 / 内边距。窄屏步骤条 `.secbar` 的负边距(`-32px`)与该 `px-8` 绑定,改内边距时要同步。

- **页内步骤条**(窄屏 <1024px 吸在导航栏下的一行目录)→ `src/components/SectionBar.astro`,用在教程、守则、四花色、单卡页;解牌页的目录由 `reading.ts` 输出,共用同一套样式(`global.css` 的 `.secbar`)。链接与小节用相同的 `data-sec` 对应,高亮在 `src/lib/sectionNav.ts`(桌面侧栏目录也用它)。标签限两三个字,320px 宽也要排得下一行。小节的锚点留白一律用 `scroll-mt-(--sec-top)`,勿写死数值。

### SPA 客户端路由(改交互必读)

`BaseLayout.astro` 的 `<head>` 引了 `<ClientRouter />`,换页不刷新。**交互脚本必须在 `astro:page-load` 里(重新)初始化,离开页面前在 `astro:before-swap` 里清理**(否则换页后失效 / 监听泄漏):

- 牌库筛选在 `src/lib/libraryFilter.ts`(`library` 与单卡页都引入):条件写在地址栏查询串,`astro:before-swap` 时就在新文档上筛好(滚动恢复才准),单卡页面包屑「牌库」经 `data-library-back` 带回条件。改地址用 `replaceState` 时**必须传回 `history.state`**,路由靠它记历史序号与滚动。
- `library`/`tutorial`/`divination` 用 `astro:page-load`;后两者的阅读进度条(`src/components/ReadingProgress.astro`)监听 scroll,须在 `before-swap` 移除。
- 手机菜单(`BaseLayout.astro`):只切 `#mobileNav` 的 `.open` 与按钮的 `.is-open`,展开 / 收起的过渡全在 CSS。换页会换掉整个导航栏,故 `before-swap` 时让新导航栏先呈展开态,`after-swap` 再收起,收起动画才完整。
- `suits.astro` 与 `ComboBrowser.astro` 的 `define:vars` 脚本用 `window.__xxxBound` 守卫 + `astro:page-load`。切换花色时 `go()` 会点一下画廊对应的筛选按钮,故 `<ComboBrowser />` 必须排在 `suits.astro` 的脚本之前。
- 解牌页(`readingPage.ts`):抽到的牌写在地址栏(`/reading?cards=hearts_6,hearts_7,diamonds_8`),`astro:before-swap` 时就在新文档上排好内容(后退时滚动恢复才准);问题与偏向只存 `sessionStorage`,**不要写进地址栏**。`sessionStorage` 里也记着当前这组牌:地址里没有 `cards` 时(从导航回来)接着上次那一组,「清空」后才不再沿用。
- 单卡页的叠加态开关(`.sp-switch`)在 `astro:page-load` 里给按钮绑定点击、切换 `document.body.classList` 的 `reverse`;标签 / 滑块 / 显义隐义文案的翻面全由 `[key].astro` 作用域 `<style>` 里的 `body.reverse …` 规则承接。`reverse` 的换页复位已在 `BaseLayout.astro` 的 `astro:before-swap` 统一 `remove`,故开关脚本无需自清理。

### 库 → 单卡页「飞牌落桌」转场

`BaseLayout.astro` 底部 `<script>`:委托拦截 `a[href^="/cards/"]` → 记原位置 → `navigate()` → `astro:after-swap` 藏目标 hero 卡 → `astro:page-load` 量真实矩形,让克隆牌从原位移动放大、过冲再落定(WAAPI,`#cardflip-stage`,样式在 `global.css` 须全局)。背景用 `html{view-transition-name:none}` + `.cf-pagein` 让导航栏以外的内容从纸色淡入;`prefers-reduced-motion` 走普通 SPA 跳转。

- **任何页面里把牌图包成 `<a href="/cards/<key>">` 就自带飞牌**(教程的四张 A、红桃三即是,链接里可以同时放引导文字),不必另写脚本。
- **飞行中可以滚动页面,落点随真卡移动**:舞台挂在 `.page-wrap` 里、用页面坐标(`position:absolute`),滚动时浏览器把飞行牌和真卡一起滚动(合成线程,无延迟无抖动);另每帧复核真卡位置,布局变动挪动了真卡也会跟过去。**勿改回 `position:fixed` 视口坐标**——飞行中一滚动,落定交接就会错位。
- **落定交接要逐像素对上**:舞台尺寸取 `getComputedStyle` 的小数值(`layoutSize`),**勿用 `offsetWidth/Height`**——它们取整,真卡高 406.35 当成 406,克隆牌就低 0.17px,Windows 100%/125% 缩放下交接时牌面明显上跳;放飞前把隐藏中的真卡用相对定位挪到整设备像素(`snapToDevicePixels`,偏移不到 1 个设备像素),克隆牌落在同一位置、清掉这个偏移,两者抗锯齿一致。
- **舞台 `z-index:39`,恰在吸顶导航栏(`z-40`)之下**:飞行牌和真卡一样会滑进导航栏底下,交接前后层级一致。所以淡入只作用于 `.page-wrap` 的直接子元素(`header` 与舞台除外),不淡 `.page-wrap` 整体(整体 opacity 会让飞行牌一起变透明)。**页面顶层元素(`.page-wrap` 的直接子元素)不要自带 `animation`**,SPA 进入时会被淡入规则覆盖;要动画就放在内层元素上。

## 两个易踩坑(改交互前必读)

1. **`<script define:vars={...}>` 是内联脚本,不经 esbuild 转译,只能写纯 JS**(`suits.astro`、`ComboBrowser.astro` 用到)。写 `as HTMLElement`、`foo!` 等 TS 语法会原样输出到浏览器、整段 SyntaxError 失效(表现为「点击没反应」)。普通 `<script>`(无 `define:vars`)会转译,TS 没问题。
2. **JS `classList.toggle()` 切换的 Tailwind 工具类,会被元素基础工具类按编译 CSS 源码顺序覆盖**(胜出的是 CSS 里靠后那条)。选中 / 激活态请改用内联 `style`,或作用域 `<style>` 里特异性更高的 `.foo.on` 规则。
