// 分析 dist/ 里渲染好的页面,供 subset-fonts.mjs(裁剪字体)与 check.mjs(推送前检查)共用:
//   texts —— 每页可见文字与会被读到的属性(标题、描述、alt 等)
//   usage —— 每个字体文件(字族 + 字重)实际要显示的字
// 字重按 CSS 层叠规则推算;媒体查询、:hover 与脚本切换的状态类都当作可能生效,只会多算、不会漏算。
// 四花色页点开后才写入的文字,靠在 linkedom 里执行页面内联脚本并逐个点击按钮取得;
// 解牌页选满三张后的内容,由 src/lib/reading.ts 渲染 sampleHands() 列出的牌面取得(覆盖全部牌、全部分支)。
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";
import * as csstree from "css-tree";
import { createServer } from "vite";

export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const DIST = join(ROOT, "dist");
export const FONT_DIR = join(ROOT, "src", "assets", "fonts");
/** 与 global.css 的 @font-face 一致 */
export const FACES = { "noto-serif-sc": [400, 700, 900], "noto-sans-sc": [400, 500, 700] };

const INLINE = new Set(["A", "B", "BR", "CODE", "EM", "I", "S", "SMALL", "SPAN", "STRONG", "SUB", "SUP", "U"]);
const SKIP = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"]);
const STATE_PSEUDO = /:(hover|focus-visible|focus-within|focus|active|visited|checked|disabled|target)\b/g;

function files(dir, ext) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(ext))
    .map((e) => join(e.parentPath ?? e.path, e.name));
}

/** 从构建出的样式表提取与字体有关的规则 */
function fontRules(css, stateClasses) {
  const vars = new Map(), rules = [], contents = new Set(), layers = [];
  let order = 0;
  const visit = (list, conditional, layer) => {
    for (const node of list ?? []) {
      if (node.type === "Atrule") {
        const prelude = node.prelude ? csstree.generate(node.prelude) : "";
        if (node.name === "layer") for (const n of prelude.split(",")) if (n && !layers.includes(n)) layers.push(n);
        if (!node.block || /keyframes|font-face|property/.test(node.name)) continue;
        visit(node.block.children, conditional || ["media", "supports", "container"].includes(node.name), node.name === "layer" ? prelude : layer);
      } else if (node.type === "Rule") {
        const found = {};
        for (const d of node.block.children) {
          if (d.type !== "Declaration") continue;
          const value = csstree.generate(d.value);
          if (d.property.startsWith("--")) { if (!conditional && !vars.has(d.property)) vars.set(d.property, value.trim()); }
          else if (d.property === "font-family" || d.property === "font-weight") found[d.property] = value;
          else if (d.property === "font" && value !== "inherit") throw new Error(`rendered.mjs 不认识 font 简写,请拆成 font-family / font-weight:${value}`);
          else if (d.property === "content") for (const m of value.matchAll(/"([^"]*)"/g)) for (const ch of m[1]) contents.add(ch);
        }
        if (!Object.keys(found).length) continue;
        for (const sel of node.prelude.children) {
          let s = csstree.generate(sel);
          if (/::?(before|after|backdrop|placeholder|marker|selection|file-selector-button|-webkit|-moz)|:host/.test(s)) continue;
          let cond = conditional;
          const loose = (re) => { const t = s.replace(re, ""); if (t !== s) { cond = true; s = t.replace(/(^|[\s>+~])(?=$|[\s>+~])/g, "$1*"); } };
          loose(STATE_PSEUDO);
          for (const c of stateClasses) loose(new RegExp(`\\.${c}(?![\\w-])`, "g"));
          const spec = (s.match(/#[\w-]+/g) ?? []).length * 1e4 + (s.match(/\.[\w\\-]+|\[[^\]]+\]|:(?!where|is|not)[\w-]+/g) ?? []).length * 100
            + (s.replace(/:where\([^)]*\)/g, "").match(/(^|[\s>+~(,])[a-z][\w-]*/g) ?? []).length;
          rules.push({ selector: s, found, cond, layer, spec, order: order++ });
        }
      }
    }
  };
  for (const text of css) visit(csstree.parse(text).children, false, null);
  const rank = (r) => (r.layer === null ? layers.length : layers.indexOf(r.layer)) * 1e12 + r.spec * 1e6 + r.order;
  for (const r of rules) r.rank = rank(r);
  const resolve = (v) => {
    for (let i = 0; i < 8 && v.includes("var("); i++) v = v.replace(/var\((--[\w-]+)(?:,((?:[^()]|\([^()]*\))*))?\)/, (_, n, d) => vars.get(n) ?? d ?? "");
    return v;
  };
  for (const r of rules) for (const k in r.found) r.found[k] = resolve(r.found[k]);
  return { rules, contents };
}

const toFamily = (v) => { const m = v.match(/Noto (Serif|Sans) SC/); return m ? `noto-${m[1].toLowerCase()}-sc` : null; };
const toWeights = (v, inherited) => {
  if (v === "inherit") return inherited;
  if (v === "bolder") return new Set([...inherited].map((w) => (w < 400 ? 400 : w < 600 ? 700 : 900)));
  if (v === "lighter") return new Set([...inherited].map((w) => (w < 600 ? 100 : w < 800 ? 400 : 700)));
  return new Set([v === "normal" ? 400 : v === "bold" ? 700 : Number(v) || 400]);
};
/** CSS 字体匹配:没有所需字重时用哪一个 */
function pickWeight(available, w) {
  const up = available.filter((x) => x >= w), down = available.filter((x) => x < w).reverse();
  if (w >= 400 && w <= 500) return [...up.filter((x) => x <= 500), ...down, ...up][0];
  return (w < 400 ? [...available.filter((x) => x <= w).reverse(), ...up] : [...up, ...down])[0];
}

function scan(document, rules, usage, onText) {
  const matched = new Map();
  for (const r of rules) for (const el of document.querySelectorAll(r.selector)) {
    if (!matched.has(el)) matched.set(el, []);
    matched.get(el).push(r);
  }
  let block = "";
  const flush = () => { if (block.trim()) onText(block.replace(/\s+/g, " ").trim()); block = ""; };
  const walk = (el, fams, weights) => {
    if (SKIP.has(el.tagName)) return;
    const own = matched.get(el) ?? [];
    const style = el.getAttribute("style") ?? "";
    if (/font(-family|-weight)?\s*:/.test(style)) throw new Error(`rendered.mjs 不分析行内 style 里的字体,请改用类名:<${el.tagName.toLowerCase()} style="${style}">`);
    const pick = (prop, inherited, parse) => {
      const rs = own.filter((r) => prop in r.found);
      const base = rs.filter((r) => !r.cond).sort((a, b) => b.rank - a.rank)[0];
      const out = new Set(base ? parse(base.found[prop], inherited) : inherited);
      for (const r of rs) if (r.cond) for (const v of parse(r.found[prop], inherited)) out.add(v);
      return out;
    };
    fams = pick("font-family", fams, (v, inh) => (v === "inherit" ? inh : new Set([toFamily(v)])));
    weights = pick("font-weight", weights, toWeights);
    const inline = INLINE.has(el.tagName);
    if (!inline) flush();
    for (const n of el.childNodes) {
      if (n.nodeType === 1) walk(n, fams, weights);
      else if (n.nodeType === 3) {
        block += n.data;
        for (const f of fams) if (f) for (const w of weights) {
          const set = usage[`${f}-${pickWeight(FACES[f], w)}`];
          for (const ch of n.data) if (ch.trim()) set.add(ch);
        }
      }
    }
    if (!inline) flush();
  };
  walk(document.body, new Set([null]), new Set([400]));
}

/** 执行页面里的内联脚本并逐个点击按钮,每次变化后回调 */
function interact(window, document, onChange) {
  const scripts = [...document.querySelectorAll("script:not([src]):not([type])")].map((s) => s.textContent).filter((s) => s.includes("astro:page-load"));
  if (!scripts.length) return;
  const store = new Map();
  const win = new Proxy(window, { get: (t, k) => (k === "scrollTo" ? () => {} : t[k]), set: (t, k, v) => { t[k] = v; return true; } });
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  for (const code of scripts) new Function("window", "document", "localStorage", code)(win, document, storage);
  document.dispatchEvent(new window.Event("astro:page-load"));
  onChange();
  for (const b of [...document.querySelectorAll("button, [role=button]")]) {
    b.dispatchEvent(new window.Event("click", { bubbles: true }));
    onChange();
  }
}

/** 用 Vite 载入 src/ 里的 TypeScript 模块(其中的 import.meta.glob 只有 Vite 认识) */
async function loadSource(path) {
  const server = await createServer({ root: ROOT, configFile: false, logLevel: "error", appType: "custom", server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  try { return await server.ssrLoadModule(path); } finally { await server.close(); }
}

export async function analyze() {
  if (!existsSync(DIST)) throw new Error("未找到 dist/,请先运行 npm run build");
  const pages = files(DIST, ".html").sort().map((f) => {
    const { window, document } = parseHTML(readFileSync(f, "utf8"));
    return { name: relative(DIST, f).replaceAll("\\", "/"), window, document };
  });
  const js = [...files(join(DIST, "_astro"), ".js").map((f) => readFileSync(f, "utf8")), ...pages.flatMap((p) => [...p.document.querySelectorAll("script")].map((s) => s.textContent))];
  const stateClasses = new Set(js.flatMap((t) => [...t.matchAll(/classList\.(?:add|toggle)\(\s*["'`]([\w-]+)/g)].map((m) => m[1])));
  const css = [...files(join(DIST, "_astro"), ".css").map((f) => readFileSync(f, "utf8")), ...pages.flatMap((p) => [...p.document.querySelectorAll("style")].map((s) => s.textContent))];
  const { rules, contents } = fontRules([...new Set(css)], stateClasses);
  const usage = Object.fromEntries(Object.entries(FACES).flatMap(([f, ws]) => ws.map((w) => [`${f}-${w}`, new Set(contents)])));
  const { createReader, sampleHands } = await loadSource("/src/lib/reading.ts");
  const reader = await createReader();
  for (const p of pages) {
    const texts = new Set(), add = (t) => t?.trim() && texts.add(t.trim());
    add(p.document.title);
    for (const m of p.document.querySelectorAll('meta[name="description"], meta[property^="og:"], meta[name^="twitter:"]')) add(m.getAttribute("content"));
    for (const a of ["alt", "title", "aria-label", "placeholder"]) for (const el of p.document.querySelectorAll(`[${a}]`)) add(el.getAttribute(a));
    const run = () => scan(p.document, rules, usage, add);
    run();
    interact(p.window, p.document, run);
    const result = p.document.getElementById("rdResult");
    if (result) { result.innerHTML = sampleHands().map((h) => reader.render(h)).join(""); run(); }
    p.texts = texts;
  }
  return { pages, usage };
}
