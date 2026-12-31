# 落差扑克牌占卜 · cards-web

一套**非线性、叠加态**的扑克牌占卜科普网站。不问吉凶,只问"此刻偏向哪一面"——每张牌由花色与数字两重含义叠合,而每一重都同时成立着自己与自己的相反:**优势即劣势,劣势即优势,随语境翻转。**

本仓库是该站点的 **Astro 实现**。视觉沿用 Claude 官网那种**手绘暖调 + 复古书卷质感 + 烫金点缀**,信息密度向维基百科看齐;桌面与移动端均已适配,全中文界面。

## 技术栈

| 用途 | 选型 |
|---|---|
| 站点框架 | [Astro](https://astro.build) 6 —— 全静态输出(`output: static`),零客户端 JS 默认 |
| 交互 | 原生 `<script>` + 作用域 `<style>` —— 无前端框架运行时;单卡页「正义 / 反义」叠加态开关也是纯原生 |
| 样式 | Tailwind CSS v4(`@tailwindcss/vite`)+ 各页作用域 `<style>` |
| 字体 | `@fontsource/noto-serif-sc` / `noto-sans-sc`,按全站实际用字裁剪后自托管(无需 CDN);♥♠♦♣ 等文字符号另合成一份符号字体,全站同一字形 |
| 牌面 | Vector Cards 3.2,54 张 SVG 置于 `public/cards_svg/` |

## 页面结构

Astro 按 `src/pages/` 的文件自动生成路由:

| 路由 | 文件 | 核心 |
|---|---|---|
| `/` | `index.astro` | 首页门户:扇形真实牌面 + 叠加态理念带 + 五个入口 + 四花色一览 |
| `/tutorial` | `tutorial.astro` | 教程读本(5 章):书式单栏 + 粘性目录 + 顶部阅读进度条;正文用表格、阶梯图、步骤等结构排版,四张 A 与红桃三可点开单卡页 |
| `/divination` | `divination.astro` | 占卜守则 · 起卦法(7 节):落差宇宙观 / 守则即算法 / 起卦流程 / 解牌的百分比 / 守则速查 / 从混沌到圆满 / 进阶 · 800 场域逆负占卜;排版与教程共用一套 |
| `/library` | `library.astro` | 牌库索引:54 牌网格 + 花色/层级筛选 |
| `/suits` | `suits.astro` | 四花色:四色可切换 + 阴阳四象限定位 + 13 牌横排;页内 `#combos` 是组合浏览器(`components/ComboBrowser.astro`):4×4 花色配对矩阵 + 精选画廊筛选 |
| `/reading` | `reading.astro` | 解牌:选抽到的三张牌,按「整体牌面 → 组合搭配 → 主牌与隐藏牌 → 其他可能的牌面 → 花色与数字 → 不同视角」六步把用得到的信息排在一处 |
| `/cards/<key>` | `cards/[key].astro` | 单卡页引擎:54 张共用一个模板,`getStaticPaths` 预渲染 |
| `/original.txt` | `original.txt.ts` | 原文:照原样呈现 `txt/扑克牌占卜.txt`,全站页脚「原文」可进 |
| `/404` | `404.astro` | 主题化 404 页 |

`key` 形如 `hearts_3` / `spades_K` / `joker_red`,花色为 `hearts` `spades` `clubs` `diamonds`,点数为 `A 2…10 J Q K`。

## 架构:内容集合 + 合成逻辑

54 张单卡**不各存一份**,而是由数据动态合成:

- **`src/content/`** —— [Content Collections](https://docs.astro.build/en/guides/content-collections/),含义按体系本质拆分共享维护:
  - `suits/*.json` —— 四花色的性格(花色面,只与花色有关)
  - `ranks/*.json` —— 十三层落差(数字面,只与点数有关)
  - `combinations/*.json` —— 精选花色组合(供组合浏览器、解牌页与单卡页引用)
- **`src/lib/cards.ts`** —— 合成引擎。`buildDeck()` 把 `花色面 × 数字面` 相乘成 52 张普通牌,再并入大小王;**每张牌的导语 / 合成 / 正反义例子写在 `OVERRIDES` 里一牌一调**,缺省则由花色 + 数字自动拼出。
- **`src/lib/reading.ts`** —— 解牌页的分析与渲染。输入三张牌,输出六步内容的 HTML;文字取自 `buildDeck()`,隐藏牌、变牌、阵列按原文举例的规律推出。
- **单卡页叠加态开关** —— 在 `src/pages/cards/[key].astro` 内以原生 `<script>`(切 `body.reverse` class)+ 作用域 `<style>`(承接标签 / 滑块 / 显义隐义文案的翻面)实现,无前端框架。拨动后同一份特质在显义与隐义之间翻面;不持久化——每次进入单卡页都从默认「正义 · 显义」开始,反义仅在本次访问内有效。
- **`src/layouts/BaseLayout.astro`** —— 全站外壳:导航(含移动端汉堡菜单)、页脚、`#rough` 手绘滤镜、点牌飞入单卡页的转场。
- **`src/components/`** —— 公共组件:`ReadingProgress`(阅读进度条)、`SectionBar`(窄屏页内步骤条)、`Tile`(正文举例用的小牌面)、`ComboBrowser`(组合浏览器)、`Divider`(分隔线)。
- **`src/styles/article.css`** —— 教程与占卜守则共用的正文排版:块间距与表格、要点、步骤、逐层等结构。

### 改东西在哪改

- **改某张牌的专属文字** → `src/lib/cards.ts` 的 `OVERRIDES`(按 `key` 补 `lede` / `synth` / `sup`)。
- **改某张牌的「综合特点 / 优势 / 劣势 / 补注」** → 同一 `OVERRIDES` 条目补 `traits` / `merits` / `flaws` / `note`(可选数组 / 字符串),单卡页「优势 / 劣势」双栏区块自动渲染。映射:缺♠→红桃、缺♥→黑桃、缺♣→方块、缺♦→梅花。
- **改某花色 / 某数字的通用含义** → 对应的 `src/content/suits|ranks/*.json`,该花色 / 数字的全部牌一并生效。
- **增删精选组合** → `src/content/combinations/` 增删 JSON,组合浏览器、解牌页与单卡页自动同步。
- **换牌面图** → 替换 `public/cards_svg/<key>.svg`,路径不变。
- **改教程 / 占卜守则的正文** → `src/pages/tutorial.astro` / `divination.astro`,带数据的文字在页面开头的数组里;排版样式在 `src/styles/article.css`。
- **改原文** → `txt/扑克牌占卜.txt`,`/original.txt` 随构建更新;其它页面的文字各自维护,不会跟着变。
- **改全站导航 / 页脚** → `src/layouts/BaseLayout.astro`。

## 设计系统

| 角色 | 取值 | 用途 |
|---|---|---|
| 纸底 | `#FAF6EF` / `#F4EDE0` | 背景,叠极淡纸张颗粒纹理 |
| 墨色 | `#2B2722` | 正文,暖近黑;黑色花色 ♠♣ |
| 烫金 | `#B8893A` / `#C9A227` | 花色符号、分隔线、首字下沉、链接 |
| 珊瑚 | `#D97757` | 交互高亮 / 选中态,克制使用 |
| 复古红 | `#A3372B` | 红色花色 ♥♦ |

- **标题 + 教程正文**:衬线 Noto Serif SC。**导航 / 牌库 / UI**:无衬线 Noto Sans SC。
- 主题色与字体在 `src/styles/global.css` 注册为 Tailwind 主题 token(`text-coral` / `bg-paper-deep` / `border-line` 等)。
- 毛边卡框用内联 SVG 滤镜 `#rough`,波浪分隔线用内联 SVG 路径;文字符号不套滤镜,各处只改颜色与大小。

## 本地开发

```bash
npm install
npm run dev      # 本地开发服务器 http://localhost:4321
npm run build    # 产物输出到 ./dist/
npm run check    # 上线前检查:构建 + 标点 + 字体用字 + 分享预览图;git push 时自动运行
npm run fonts    # 按 dist/ 里实际显示的字重新裁剪字体(需 Python 3 + fonttools + brotli)
npm run preview  # 本地预览构建产物
```

改了文案、加了卡或换了字重后,依次运行 `npm run build` → `npm run fonts` → `npm run check`,并提交 `src/assets/fonts/`;漏跑时检查会列出缺少的字。

> 注意:单卡页的开关是打包后的原生 module `<script>`,直接用 `file://` 双击打开 `dist` 里的 HTML 不会执行(module 脚本受 CORS 限制),请用 `npm run preview` 或任意静态服务器访问。

## 部署

线上 https://cards.yusteven.com 由 Cloudflare Workers 提供(纯静态资源,无 Worker 脚本)。Worker 配置在 `cloudflare.config.ts`,响应头在 `public/_headers`。

`git push` 前会自动运行 `npm run check`,不通过则中止推送(钩子在 `npm install` 时启用)。推送到 `main` 后,Cloudflare Workers Builds 会自动运行 `npm run build` 和 `npx cf deploy ./dist` 并上线;其它分支不构建。

不从本机部署;构建设置、查看日志与手动重新构建见 `CLAUDE.md` 的部署章节。

## ⚠️ 维护须知(两个易踩坑)

1. **`<script define:vars={...}>` 是内联脚本,不经 esbuild 转译,只能写纯 JS**(`suits.astro`、`ComboBrowser.astro` 用到)。写了 `as HTMLElement`、`foo!` 等 TS 语法会原样输出到浏览器、整段脚本 SyntaxError 失效(表现为"点击没反应")。普通 `<script>`(无 `define:vars`)则会转译,TS 语法没问题。
2. **用 JS `classList.toggle()` 切换的 Tailwind 工具类,会被元素上的基础工具类按 CSS 源码顺序覆盖**(胜出的是编译 CSS 里靠后的那条,不是 class 属性里靠后的)。选中 / 激活态请改用内联 `style` 或作用域 `<style>` 里特异性更高的 `.foo.on` 规则。

## 素材

- 牌面:**Vector Cards (Version 3.2)**,贯穿全站 54 张(52 + 大小王)。
- 字体:Noto Serif SC / Noto Sans SC(`@fontsource`,自托管)。
