// 上线前检查:构建,再检查成品页面的标点、字体用字与分享预览图。
//   npm run check           检查当前工作区
//   node … --pre-push       由 .githooks/pre-push 在 git push 前自动调用,标准输入是 git 给出的推送列表
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const fail = (title, lines = []) => {
  console.error(`\n✗ ${title}`);
  for (const l of lines) console.error(`    ${l}`);
};
const stop = (...args) => { fail(...args); process.exit(1); };

// ── 推送前:确认检查的就是要推送的内容 ──
if (process.argv.includes("--pre-push")) {
  const pushed = readFileSync(0, "utf8").split("\n").map((l) => l.trim().split(/\s+/))
    .filter(([ref, sha]) => ref?.startsWith("refs/heads/") || (sha && /[^0]/.test(sha) && !ref.startsWith("refs/tags/")))
    .filter(([, sha]) => /[^0]/.test(sha)); // 全 0 表示删除远端分支
  if (!pushed.length) process.exit(0);
  const head = git("rev-parse", "HEAD^{tree}");
  const other = pushed.filter(([, sha]) => git("rev-parse", `${sha}^{tree}`) !== head);
  if (other.length) stop("要推送的不是当前检出的版本,无法检查。请先切换到该分支再推送:", other.map(([ref]) => ref));
  const dirty = git("status", "--porcelain", "--", "src", "public", "txt", "scripts", "package.json", "package-lock.json", "astro.config.mjs", "tsconfig.json", "cloudflare.config.ts");
  if (dirty) stop("有未提交的改动,检查结果会与推送内容不符。请先提交或 git stash,再推送:", dirty.split("\n"));
}

// ── 构建 ──
if (!existsSync(join(ROOT, "node_modules", "linkedom"))) stop("依赖未安装或已过期,请先运行 npm install");
console.log("▸ 构建");
const build = spawnSync(process.execPath, [join(ROOT, "node_modules", "astro", "bin", "astro.mjs"), "build"], { cwd: ROOT, encoding: "utf8" });
if (build.status !== 0) stop("构建失败", `${build.stdout}\n${build.stderr}`.trim().split("\n").slice(-25));

const { analyze, DIST, FONT_DIR } = await import("./rendered.mjs");
const { create } = await import("fontkitten");
const { pages, usage } = await analyze();
let failed = false;

// ── 标点:中文语句里用全角标点,引号用「」(内层『』) ──
console.log("▸ 标点");
const CJK = "[\\p{Script=Han}、。，：；？！（）「」『』♥♠♦♣★]";
const RULES = [
  [/["“”‘’]/gu, "引号应为「」"],
  [/[()]/gu, "括号应为（）"],
  [/[,;](?!\d{3}\b)/gu, "逗号、分号应为 ， ；"],
  [new RegExp(`(?<=${CJK}\\s?)[:!?]|[:!?](?=\\s?${CJK})`, "gu"), "冒号、问号、叹号应为 ： ？ ！"],
];
const bad = new Map();
for (const p of pages) for (const text of p.texts) {
  if (!/\p{Script=Han}/u.test(text)) continue;
  for (const [re, advice] of RULES) for (const m of text.matchAll(re)) {
    const key = `…${text.slice(Math.max(0, m.index - 12), m.index)}【${m[0]}】${text.slice(m.index + 1, m.index + 11)}…  ${advice}`;
    if (!bad.has(key)) bad.set(key, new Set());
    bad.get(key).add(p.name);
  }
}
if (bad.size) {
  failed = true;
  const list = [...bad].map(([k, ps]) => `${[...ps][0]}${ps.size > 1 ? ` 等 ${ps.size} 页` : ""}:${k}`);
  fail(`网页文字里有 ${bad.size} 处半角标点或直引号`, [...list.slice(0, 20), ...(list.length > 20 ? [`(其余 ${list.length - 20} 处略)`] : [])]);
}

// ── 字体:每个字重要显示的字都在裁剪后的字体里 ──
console.log("▸ 字体用字");
const charset = (name) => new Set(create(readFileSync(join(FONT_DIR, `${name}.woff2`))).characterSet);
const symbols = charset("symbols");
const missing = Object.entries(usage).flatMap(([name, chars]) => {
  const has = charset(name);
  const lack = [...chars].filter((c) => !has.has(c.codePointAt(0)) && !symbols.has(c.codePointAt(0)));
  return lack.length ? [`${name}:${lack.join("")}`] : [];
});
if (missing.length) {
  failed = true;
  fail("字体里缺少这些字,网页上会显示成别的字体。请运行 npm run fonts 并提交 src/assets/fonts/", missing);
}

// ── 分享预览图:每页各有一张 1200×630 的 PNG(404 沿用首页的) ──
console.log("▸ 分享预览图");
const owner = new Map();
const wrong = pages.flatMap((p) => {
  const url = p.document.querySelector('meta[property="og:image"]')?.getAttribute("content");
  if (!url?.startsWith("https://")) return [`${p.name}:缺少 og:image`];
  const path = new URL(url).pathname, file = join(DIST, path);
  if (!existsSync(file)) return [`${p.name}:找不到 ${path}`];
  if (p.name !== "404.html") {
    if (owner.has(path)) return [`${p.name}:与 ${owner.get(path)} 用了同一张 ${path}`];
    owner.set(path, p.name);
  }
  const b = readFileSync(file);
  const size = b.toString("latin1", 1, 4) === "PNG" ? `${b.readUInt32BE(16)}×${b.readUInt32BE(20)}` : "不是 PNG";
  return size === "1200×630" ? [] : [`${p.name}:${path} ${size},应为 1200×630`];
});
if (wrong.length) { failed = true; fail("分享预览图有问题", wrong); }

if (failed) { console.error("\n检查未通过。"); process.exit(1); }
console.log(`✓ 检查通过(${pages.length} 页)`);
