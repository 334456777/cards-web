# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

落差扑克牌占卜 · Astro 6 + Tailwind v4 的全静态科普站(零框架运行时,交互全用原生 `<script>`)。完整架构、页面结构、内容集合/合成逻辑、设计系统见 @README.md(本文件不重复这些,只记 README 没有、或一旦缺失就会做错的操作要点)。

## 注释约定

注释只描述代码**当前**的行为与缘由;**不要添加过程性 / 历史性注释**(如「原先…现改为…」「为修复某 bug」「以前是 X」)。改动后顺手清掉演变叙述,让人和 AI 读到的永远是最终态、无歧义。

## 命令与验证

- `npm run dev` —— 开发服务器 http://localhost:4321
- `npm run build` —— 产物到 `./dist/`。**本仓库无测试、无 lint,`build`(含 Astro/TS 类型检查)是唯一验证关卡——改完务必跑一次。**
- `npm run preview` —— 预览构建产物。**单卡页的叠加态开关是打包后的原生 module `<script>`,`file://` 双击不会执行(module 脚本受 CORS 限制)**,必须经 preview 或静态服务器访问。
- `npm run fonts` —— 字体子集化(`scripts/subset-fonts.mjs`):扫 `dist/` 渲染产物的实际用字,从 `@fontsource` 源裁出只含这些字的 woff2 到 `src/assets/fonts/`(每字重 1MB+ → ~230-300KB,消中文大字体 FOUT 跳变)。**流程:先 `npm run build` 出 dist → `npm run fonts` → 再 `npm run build` 让子集进产物;改文案/加卡引入新字后必须重跑**,否则新字无字形。花色与花饰符号(♥♠♦♣★❦→① 等)不在 Noto SC 简体子集里,由同一脚本调 `scripts/subset-symbols.py` 合成 `symbols.woff2`(字体族 `Site Symbols`,排在 `--font-serif/--font-sans` 首位),否则各平台用系统字体兜底、大小不一,iOS 还可能变彩色 emoji;**作用域样式里写字体一律用 `var(--font-serif)` / `var(--font-sans)`,勿写死字体名**;用了 `global.css` 里 `unicode-range` 之外的新符号要一并补上。需本机 `python3 + fonttools + brotli`;子集 woff2 已 commit,故 CI 的 `npm run build` 无需 python(Vite 把字体打包成带内容哈希的 `/_astro/*.woff2`,换字体即换地址,不受 CDN 旧缓存影响;**勿移回 `public/`**)。字体声明在 `global.css` 的 6 个 `@font-face`(`font-display:optional`)+ `BaseLayout` 首屏 preload 三个关键字重(`?url` 导入,须与 `@font-face` 指向同一文件)。
- **`npm run build` 三平台(含 Windows 本机)一致可跑**:`content.config.ts` 的 glob `base` 必须传 file URL(`new URL("./content/xxx/", import.meta.url)`)——这是 Astro 文档钦定的「absolute file URL」形态。**勿改回 `path.join(__dirname, …)` 绝对路径字符串**:Windows 上盘符 `C:` 会被 glob loader 的 `new URL(base, root)` 误判为 scheme、`fileURLToPath` 抛 "must be of scheme file"(Linux 以 `/` 开头侥幸不炸,故仅 Windows 受害)。

## 部署到 Cloudflare Workers(构建走 CI,部署在本机)

**部署铁律:只部署 CI/CD(GitHub Actions)产出的 `dist` 工件。** 不为部署做本地构建,本地 `npm run build` 的产物(仅供验证与字体子集化)一律不得上线——要改线上内容,就改源码 → 推送 → 等 CI 构建成功 → 按下文部署对应提交的工件。

https://cards.yusteven.com 由 Cloudflare Worker `yusteven-cards` 提供,只有静态资源、没有 Worker 脚本。它的行为由仓库里的两个文件决定:

- `cloudflare.config.ts` —— Worker 名、自定义域名、URL 形式(`drop-trailing-slash`:带尾斜杠的地址 307 跳到不带的)、404 用 `/404.html`。
- `public/_headers` —— 响应头,随构建进入 `dist/`;`/_astro/*` 文件名带内容哈希,故设为永久缓存;其它路径用 Cloudflare 默认的 `max-age=0, must-revalidate`。

构建走 **GitHub Actions**(`.github/workflows/build.yml`):push 到 `main` 且命中代码 `paths`(`src/` `public/` `astro.config.mjs` `package*.json` `tsconfig.json` 或工作流自身),或手动 `workflow_dispatch`,即在 Linux + Node 22 跑 `npm ci && npm run build`,上传 `dist/` 工件 `dist`。**部署 = 本机把工件下载到 `./dist` + `npx cf deploy ./dist`**。

本机要求:Node ≥ 22.19;`gh` 已登录;跑过 `npm ci`(`cf` 用项目内 `devDependencies` 的版本,没装时 `npx` 会误用全局旧版);`npx cf auth whoami` 显示已登录,否则先 `npx cf auth login`。

```powershell
# 1. 提交并推送 → 触发 CI 构建
git add -A && git commit -m "..." && git push origin main

# 2. 在仓库根目录,按当前提交号找到它的构建,等成功后下载工件到 ./dist → 部署
#    整块一起执行:任何一步失败即中止,不会动线上(需 PowerShell 7.4+)
& {
  $ErrorActionPreference = 'Stop'; $PSNativeCommandUseErrorActionPreference = $true
  $sha = git rev-parse HEAD; $id = $null
  foreach ($i in 1..20) {   # 刚推送时构建可能还没出现在列表里,最多等约 1 分钟
    $id = gh run list -w build.yml -c $sha -L1 --json databaseId -q '.[].databaseId'
    if ($id) { break }; Start-Sleep 3
  }
  if (-not $id) { throw "提交 $sha 没有对应的 CI 构建" }
  gh run watch $id --exit-status --interval 5
  if (Test-Path dist) { Remove-Item dist -Recurse -Force }   # 清掉本地构建,只留工件
  gh run download $id -n dist -D dist
  if (-not (Test-Path dist/index.html)) { throw '工件里没有 index.html' }
  npx cf deploy ./dist
}
```

macOS / Linux 下第 2 步的写法:

```bash
# 括号子 shell + set -e:任何一步失败即中止,不会动线上
( set -e
  SHA=$(git rev-parse HEAD); ID=
  for i in $(seq 20); do   # 刚推送时构建可能还没出现在列表里,最多等约 1 分钟
    ID=$(gh run list -w build.yml -c "$SHA" -L1 --json databaseId -q '.[].databaseId')
    [ -n "$ID" ] && break; sleep 3
  done
  [ -n "$ID" ] || { echo "提交 $SHA 没有对应的 CI 构建"; exit 1; }
  gh run watch "$ID" --exit-status --interval 5
  command rm -rf dist   # 清掉本地构建,只留工件;command 绕过 rm 的别名
  gh run download "$ID" -n dist -D dist; test -s dist/index.html
  npx cf deploy ./dist
)
```

- 两套命令都**按提交号取构建**,勿改回「取最近一次」(`-b main -L1`):刚推送时列表里最新的往往还是上一次构建,会把旧版再部署一遍。
- 只改文档不会触发 CI,也无需部署。只改 `cloudflare.config.ts` 同样不触发,但需要部署:推送后先 `gh workflow run build.yml --ref main` 手动构建,再执行第 2 步。
- 想先看会部署什么,用 `npx cf deploy ./dist --dry-run`:只检查配置与文件,不碰线上。

CI 只构建产工件、不含部署(已明确否决在 CI 里加 deploy job)。

## 改东西在哪改

54 张单卡不各存一份,由 `花色面 × 数字面` 动态合成(引擎 `src/lib/cards.ts` 的 `buildDeck()`)。README 的「改东西在哪改」是概览,以下补它没细讲的:

- **某张牌的专属文字 / 特质** → `src/lib/cards.ts` 的 `OVERRIDES`,按 `key`(`hearts_3` / `joker_red`)补 `lede`/`synth`/`sup`;再补 `traits`/`merits`/`flaws`/`note`(均可选)驱动单卡页底部「优势 / 劣势」双栏(随叠加态一明一暗,四者全空则整块不出现)。缺色映射:**缺♠→红桃 · 缺♥→黑桃 · 缺♣→方块 · 缺♦→梅花**。已覆盖 A/2/3–7/J/Q/K(8/9 用 `note`、10 用 `traits`)。
- **同数字两两组合词条** → `src/lib/cards.ts` 的 `RANK_PAIRS`(A–9 全量,每阶 6 组、任一花色恰 3 组);单卡页只展示含本牌花色的那 3 组。
- **某花色 / 某数字的通用含义** → `src/content/suits|ranks/*.json`(schema 在 `src/content.config.ts`);**精选组合** → `src/content/combinations/*.json`。
- **占卜守则 / 起卦法** → `src/pages/divination.astro`(镜像 `tutorial.astro` 骨架);入口在 `BaseLayout.astro` 导航/页脚、`index.astro` 门户卡。
- **导航 / 页脚 / `#rough` 手绘滤镜** → `src/layouts/BaseLayout.astro`;**主题色与字体 token**(`text-coral`/`bg-paper-deep`/`border-line`…)→ `src/styles/global.css`。
- **页面外层容器统一用 `max-w-[1280px] mx-auto px-8`**(导航、页脚、`Divider`、各页面包屑 / 标题 / 正文一致,保证左缘对齐)。**新加的页沿用此模板**,勿用其它宽度 / 内边距。教程 / 守则的移动端目录 `.mtoc` 负边距(`-32px`)与该 `px-8` 绑定,改内边距时要同步。

### SPA 客户端路由(改交互必读)

`BaseLayout.astro` 的 `<head>` 引了 `<ClientRouter />`,换页不刷新。**交互脚本必须在 `astro:page-load` 里(重新)初始化,离开页面前在 `astro:before-swap` 里清理**(否则换页后失效 / 监听泄漏):

- 牌库筛选在 `src/lib/libraryFilter.ts`(`library` 与单卡页都引入):条件写在地址栏查询串,`astro:before-swap` 时就在新文档上筛好(滚动恢复才准),单卡页面包屑「牌库」经 `data-library-back` 带回条件。改地址用 `replaceState` 时**必须传回 `history.state`**,路由靠它记历史序号与滚动。
- `library`/`tutorial`/`divination` 用 `astro:page-load`;后两者 scroll/IntersectionObserver 需在 `before-swap` 断开,且**用各自独立元素 id**(tutorial:`progress`/`c1..c5`/`data-t`;divination:`dvprogress`/`d1..d7`/`data-d`)避免串扰。
- `suits`/`combinations` 的 `define:vars` 脚本用 `window.__xxxBound` 守卫 + `astro:page-load`。
- 单卡页的叠加态开关(`.sp-switch`)在 `astro:page-load` 里给按钮绑定点击、切换 `document.body.classList` 的 `reverse`;标签 / 滑块 / 显义隐义文案的翻面全由 `[key].astro` 作用域 `<style>` 里的 `body.reverse …` 规则承接。`reverse` 的换页复位已在 `BaseLayout.astro` 的 `astro:before-swap` 统一 `remove`,故开关脚本无需自清理。

### 库 → 单卡页「飞牌落桌」转场

`BaseLayout.astro` 底部 `<script>`:委托拦截 `a[href^="/cards/"]` → 记原位置 → `navigate()` → `astro:after-swap` 藏目标 hero 卡 → `astro:page-load` 量真实矩形,让克隆牌从原位移动放大、过冲再落定(WAAPI,`#cardflip-stage`,样式在 `global.css` 须全局)。背景用 `html{view-transition-name:none}` + `.cf-pagein` 让导航栏以外的内容从纸色淡入;`prefers-reduced-motion` 走普通 SPA 跳转。

- **飞行中可以滚动页面,落点随真卡移动**:舞台挂在 `.page-wrap` 里、用页面坐标(`position:absolute`),滚动时浏览器把飞行牌和真卡一起滚动(合成线程,无延迟无抖动);另每帧复核真卡位置,布局变动挪动了真卡也会跟过去。**勿改回 `position:fixed` 视口坐标**——飞行中一滚动,落定交接就会错位。
- **落定交接要逐像素对上**:舞台尺寸取 `getComputedStyle` 的小数值(`layoutSize`),**勿用 `offsetWidth/Height`**——它们取整,真卡高 406.35 当成 406,克隆牌就低 0.17px,Windows 100%/125% 缩放下交接时牌面明显上跳;放飞前把隐藏中的真卡用相对定位挪到整设备像素(`snapToDevicePixels`,偏移不到 1 个设备像素),克隆牌落在同一位置、清掉这个偏移,两者抗锯齿一致。
- **舞台 `z-index:39`,恰在吸顶导航栏(`z-40`)之下**:飞行牌和真卡一样会滑进导航栏底下,交接前后层级一致。所以淡入只作用于 `.page-wrap` 的直接子元素(`header` 与舞台除外),不淡 `.page-wrap` 整体(整体 opacity 会让飞行牌一起变透明)。**页面顶层元素(`.page-wrap` 的直接子元素)不要自带 `animation`**,SPA 进入时会被淡入规则覆盖;要动画就放在内层元素上。

## 两个易踩坑(改交互前必读)

1. **`<script define:vars={...}>` 是内联脚本,不经 esbuild 转译,只能写纯 JS**(`suits.astro`、`combinations.astro` 用到)。写 `as HTMLElement`、`foo!` 等 TS 语法会原样输出到浏览器、整段 SyntaxError 失效(表现为「点击没反应」)。普通 `<script>`(无 `define:vars`)会转译,TS 没问题。
2. **JS `classList.toggle()` 切换的 Tailwind 工具类,会被元素基础工具类按编译 CSS 源码顺序覆盖**(胜出的是 CSS 里靠后那条)。选中 / 激活态请改用内联 `style`,或作用域 `<style>` 里特异性更高的 `.foo.on` 规则。
