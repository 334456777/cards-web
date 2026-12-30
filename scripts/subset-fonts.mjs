// 字体子集化:按 dist/ 渲染产物里每个字重实际显示的字(由 rendered.mjs 统计),从 @fontsource 源字体
// 裁出 src/assets/fonts/ 下的 woff2。各字重用字相差很大(正文宋体约 1500 个汉字,标题 900 字重不足 100 个),故各裁各的。
//
// 用法:先 `npm run build` 生成最新 dist,再 `npm run fonts`,然后再 `npm run build` 让子集字体进产物。
// 改文案 / 加卡 / 改字重后需重跑;漏跑时 `npm run check`(推送前自动运行)会列出缺少的字。
//
// 依赖:Python 3 + fonttools + brotli(pip3 install fonttools brotli),命令名 python3 或 python 均可。子集字体已 commit 进仓库,
// 故 CI 的 npm run build 无需 python——Vite 会把 src/assets/fonts/ 打包成带内容哈希的文件。
import { execFile, execFileSync, execSync } from "node:child_process";
import { writeFileSync, mkdirSync, mkdtempSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { ROOT, FONT_DIR as OUT, FACES, analyze } from "./rendered.mjs";

// 常用标点与 ASCII 每个字重都带上,改标点、数字、字母时不必重裁
const BASE = String.fromCharCode(...Array.from({ length: 94 }, (_, i) => i + 33)) + "，。、：；？！（）「」『』《》—…·";
const FONTS = Object.entries(FACES).flatMap(([pkg, weights]) => weights.map((w) => [pkg, w]));

let usage;
try { ({ usage } = await analyze()); } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }

mkdirSync(OUT, { recursive: true });
// 取得 Python 解释器的真实路径:Windows 上 python3 可能是 pyenv 的 .bat 转发或应用商店的占位程序,不能直接 execFile
const python = ["python3", "python"].map((cmd) => {
  try {
    return execSync(`${cmd} -c "import sys, fontTools, brotli; print(sys.executable)"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch { return ""; }
}).find(Boolean);
if (!python) { console.error("✗ 需要 Python 3 与 fonttools、brotli:pip3 install fonttools brotli"); process.exit(1); }

const tmp = mkdtempSync(join(tmpdir(), "cards-web-fonts-"));
process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));
const charsFile = (name, chars) => {
  const file = join(tmp, `${name}.txt`);
  writeFileSync(file, [...chars].sort().join(""), "utf8");
  return file;
};

const run = promisify(execFile);
const sizes = await Promise.all(FONTS.map(async ([pkg, w]) => {
  const chars = new Set([...BASE, ...usage[`${pkg}-${w}`]]);
  const src = join(ROOT, "node_modules", "@fontsource", pkg, "files", `${pkg}-chinese-simplified-${w}-normal.woff2`);
  const out = join(OUT, `${pkg}-${w}.woff2`);
  await run(python, ["-m", "fontTools.subset", src, `--text-file=${charsFile(`${pkg}-${w}`, chars)}`,
    "--flavor=woff2", `--output-file=${out}`, "--layout-features=", "--no-hinting", "--desubroutinize"]);
  const o = statSync(src).size, s = statSync(out).size;
  console.log(`  ${pkg}-${w}: ${chars.size} 字符,${Math.round(o / 1024)}KB → ${Math.round(s / 1024)}KB`);
  return [o, s];
}));
const all = charsFile("all", new Set([BASE, ...Object.values(usage)].flatMap((s) => [...s])));
execFileSync(python, [join(ROOT, "scripts", "subset-symbols.py"), ROOT, all, join(OUT, "symbols.woff2")], { stdio: "inherit", env: { ...process.env, PYTHONUTF8: "1" } });
const total = (k) => Math.round(sizes.reduce((n, s) => n + s[k], 0) / 1024);
console.log(`总计: ${total(0)}KB → ${total(1)}KB`);
