/**
 * 分享预览图(1200×630 PNG),每页一张,由 src/pages/og/[name].png.ts 在构建时生成,地址为 /og/<name>.png。
 * 文字用 @fontsource 完整字体的字形轮廓绘制,不依赖构建机上安装的字体;牌面取自 public/cards_svg/。
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { create } from "fontkitten";
import { buildDeck } from "./cards";

const WIDTH = 1200, HEIGHT = 630, LEFT = 84;
const INK = "#2B2722", SOFT = "#5b5246", FAINT = "#8b8173", GOLD = "#B8893A", RED = "#A3372B", PAPER = "#FAF6EF";
const CARD_RATIO = 88 / 63;

type Run = [text: string, color?: string];
/** 一张牌:中心坐标、宽度与旋转角度。先写的在下层 */
interface Placed { key: string; x: number; y: number; w: number; rot: number }
interface Spec { kicker: Run[]; title: Run[][]; titleSize: number; sub?: string; lead: string; cards: Placed[]; brand?: boolean }

/** 扇形展开:绕牌下方的支点旋转,order 为叠放次序(缺省从左到右) */
function fan(keys: string[], o: { x: number; y: number; w: number; step: number; pivot?: number; order?: number[] }): Placed[] {
  const r = o.w * CARD_RATIO * (o.pivot ?? 1);
  return (o.order ?? keys.map((_, i) => i)).map((i) => {
    const rot = (i - (keys.length - 1) / 2) * o.step, a = (rot * Math.PI) / 180;
    return { key: keys[i], x: o.x + r * Math.sin(a), y: o.y + r * (1 - Math.cos(a)), w: o.w, rot };
  });
}

/** 栏目页的文字与构图。新增页面时在此补一项,键为地址最后一段 */
const SUITS: Run[] = [["♥", RED], ["♠", INK], ["♦", RED], ["♣", INK]];
const PAGES: Record<string, Spec> = {
  index: {
    kicker: [["非线性解牌体系  "], ...SUITS], title: [[["落差扑克牌"]], [["占卜"]]], titleSize: 104, lead: "每张牌，都同时藏着它的反面", brand: false,
    cards: fan(["spades_A", "diamonds_7", "hearts_3", "clubs_10", "joker_red"], { x: 892, y: 300, w: 198, step: 12.5, order: [0, 1, 4, 3, 2] }),
  },
  tutorial: {
    kicker: [["入门读本 · 五章"]], title: [[["读懂落差体系"]]], titleSize: 96, lead: "每张牌都由花色与数字两重含义叠合而成，而每一重含义，都同时藏着它的反面。",
    cards: fan(["hearts_A", "spades_7", "diamonds_K"], { x: 930, y: 300, w: 214, step: 15 }),
  },
  divination: {
    kicker: [["起卦法 · 守则即算法"]], title: [[["怎样起一卦"]]], titleSize: 100, lead: "守则不是束缚，而是一套算法：洗牌、起卦、按落差体系解读牌阵。",
    cards: [{ key: "back", x: 806, y: 330, w: 170, rot: -5 }, { key: "back", x: 1054, y: 330, w: 170, rot: 5 }, { key: "spades_Q", x: 930, y: 302, w: 200, rot: 0 }],
  },
  library: {
    kicker: [["四花色 × 十三层落差"]], title: [[["牌库"]]], titleSize: 120, sub: "54 张牌全谱", lead: "每张都能代表自身的反面。点开任意一张，读它的显义与隐义。",
    cards: fan(["hearts_K", "spades_Q", "diamonds_J", "clubs_9", "hearts_5", "spades_2", "joker_black"], { x: 936, y: 292, w: 160, step: 8, pivot: 1.15 }),
  },
  suits: {
    kicker: [["花色性格 · 正向 × 阴影"]], title: [[["四花色"]]], titleSize: 116, lead: "红桃、黑桃、方块、梅花各自的正逆两面，以及它们两两、三三相遇时的组合。",
    cards: fan(["hearts_A", "spades_A", "diamonds_A", "clubs_A"], { x: 930, y: 296, w: 190, step: 12 }),
  },
  reading: {
    kicker: [["先整体 · 再细部"]], title: [[["解牌"]]], titleSize: 120, lead: "抽到的三张牌，按整体牌面、两两组合、隐藏牌与每张牌的两面，排在一处对照。",
    cards: [{ key: "hearts_6", x: 800, y: 322, w: 172, rot: -4 }, { key: "hearts_7", x: 930, y: 302, w: 172, rot: 0 }, { key: "diamonds_8", x: 1060, y: 322, w: 172, rot: 4 }],
  },
};

/** 页面地址 → 预览图名;404 没有固定地址,沿用首页的图 */
export function ogNameFor(pathname: string): string {
  const last = pathname.replace(/\/index\.html$|\.html$|\/$/, "").split("/").pop() ?? "";
  if (last === "" || last === "404") return "index";
  if (last in PAGES || pathname.startsWith("/cards/")) return last;
  throw new Error(`${pathname} 没有分享预览图,请在 src/lib/og.ts 的 PAGES 里补一项 ${last}`);
}

export async function ogSpecs(): Promise<Record<string, Spec>> {
  const cards = (await buildDeck()).map((c): [string, Spec] => [c.key, {
    kicker: [[c.kicker]],
    title: [[[c.name], [` ${c.sym}`, c.accent], [c.special ? "" : c.rank]]], titleSize: 100,
    sub: c.tags.join(" · "), lead: c.lede.replace(/<[^>]+>/g, ""),
    cards: [{ key: "back", x: 912, y: 322, w: 288, rot: -9 }, { key: c.key, x: 952, y: 312, w: 296, rot: 3 }],
  }]);
  return { ...PAGES, ...Object.fromEntries(cards) };
}

/* ── 文字 ── */
const FONT_FILES = {
  serif: "node_modules/@fontsource/noto-serif-sc/files/noto-serif-sc-chinese-simplified-400-normal.woff2",
  title: "node_modules/@fontsource/noto-serif-sc/files/noto-serif-sc-chinese-simplified-900-normal.woff2",
  sans: "node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-500-normal.woff2",
  bold: "node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-700-normal.woff2",
  symbols: "src/assets/fonts/symbols.woff2",
};
type Face = keyof typeof FONT_FILES;
type Font = { unitsPerEm: number; hasGlyphForCodePoint(c: number): boolean; glyphForCodePoint(c: number): { advanceWidth: number; path: { toSVG(): string } } };
const memo = <T>(fn: (key: string) => Promise<T>) => {
  const cache = new Map<string, Promise<T>>();
  return (key: string) => { if (!cache.has(key)) cache.set(key, fn(key)); return cache.get(key)!; };
};
const loadFont = memo(async (face) => create(await readFile(join(process.cwd(), FONT_FILES[face as Face]))) as unknown as Font);

const glyphs = new Map<string, { width: number; d: string }>();
async function glyph(face: Face, ch: string) {
  const id = face + ch;
  if (!glyphs.has(id)) {
    const cp = ch.codePointAt(0)!;
    let font = await loadFont(face);
    if (!font.hasGlyphForCodePoint(cp)) font = await loadFont("symbols");
    if (!font.hasGlyphForCodePoint(cp)) throw new Error(`分享预览图的字体里没有「${ch}」`);
    const g = font.glyphForCodePoint(cp), s = 1000 / font.unitsPerEm;
    glyphs.set(id, { width: (g.advanceWidth * s) / 1000, d: ch.trim() ? `<path transform="scale(${s})" d="${g.path.toSVG()}"/>` : "" });
  }
  return glyphs.get(id)!;
}
async function measure(face: Face, text: string, size: number, tracking = 0) {
  let w = 0;
  for (const ch of text) w += ((await glyph(face, ch)).width + tracking) * size;
  return w;
}
/** 单行文字,y 为基线 */
async function line(face: Face, runs: Run[], x: number, y: number, size: number, color: string, tracking = 0) {
  let out = "";
  for (const [text, c = color] of runs) {
    let body = "", dx = 0;
    for (const ch of text) {
      const g = await glyph(face, ch);
      if (g.d) body += `<g transform="translate(${(dx * 1000).toFixed(1)} 0)">${g.d}</g>`;
      dx += g.width + tracking;
    }
    out += `<g fill="${c}" transform="translate(${x.toFixed(1)} ${y}) scale(${size / 1000} ${-size / 1000})">${body}</g>`;
    x += dx * size;
  }
  return out;
}
/** 中文折行:英文、数字与「♣K」这样的牌名不拆开,标点不落在行首、起始括号不落在行尾 */
async function wrap(face: Face, text: string, size: number, max: number) {
  const units = text.match(/[♥♠♦♣]?[A-Za-z0-9+.%]+|——|[\s\S]/gu) ?? [];
  const noStart = /^[，。、：；？！）」』》…·]|^——/, noEnd = /^[（「『《]/;
  const lines: string[] = [];
  let start = 0, width = 0;
  for (let i = 0; i < units.length; i++) {
    const w = await measure(face, units[i], size);
    // 行末标点的右半是空白,允许探出半个字
    if (width + w > max + (noStart.test(units[i]) ? size / 2 : 0) && i > start) {
      let cut = i;
      while (cut > start + 1 && (noStart.test(units[cut]) || noEnd.test(units[cut - 1]))) cut--;
      lines.push(units.slice(start, cut).join("").trim());
      start = cut; i = cut - 1; width = 0;
      continue;
    }
    width += w;
  }
  lines.push(units.slice(start).join("").trim());
  return lines.filter(Boolean);
}

/* ── 牌 ── */
const cardImage = memo(async (key) => {
  const { default: sharp } = await import("sharp");
  const png = await sharp(join(process.cwd(), "public/cards_svg", `${key}.svg`), { density: 220 }).resize({ width: 592 }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
});
async function drawCard({ key, x, y, w, rot }: Placed) {
  const h = w * CARD_RATIO, box = `x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${w * 0.055}"`;
  return `<g transform="translate(${x} ${y})"><rect ${box} transform="translate(0 ${w * 0.06}) rotate(${rot})" fill="${INK}" opacity=".3" filter="url(#blur)"/>
    <g transform="rotate(${rot})"><clipPath id="c-${key}-${Math.round(x)}"><rect ${box}/></clipPath><rect ${box} fill="#fff"/>
    <image href="${await cardImage(key)}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="none" clip-path="url(#c-${key}-${Math.round(x)})"/>
    <rect ${box} fill="none" stroke="#d8ccb6" stroke-width="1.5"/></g></g>`;
}

/** 折行后若末行只剩两三个字,略微收窄让各行更匀称(行数不变) */
async function wrapEven(face: Face, text: string, size: number, max: number) {
  const lines = await wrap(face, text, size, max);
  for (let m = max - size / 2; lines.length > 1 && m > max * 0.75; m -= size / 2) {
    if (lines.at(-1)!.length > 4) break;
    const next = await wrap(face, text, size, m);
    if (next.length !== lines.length) break;
    lines.splice(0, lines.length, ...next);
  }
  return lines;
}

export async function renderOg(spec: Spec): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  const titleGap = spec.titleSize * 1.16, textWidth = 600;
  let leadSize = 31, leadGap = 50, lead = await wrapEven("serif", spec.lead, leadSize, textWidth);
  if (lead.length > 3) { leadSize = 28; leadGap = 44; lead = await wrapEven("serif", spec.lead, leadSize, textWidth); }
  const height = 26 + 22 + spec.title.length * titleGap + (spec.sub ? 46 : 0) + 18 + lead.length * leadGap;
  let y = (HEIGHT - height) / 2 - (spec.brand === false ? 0 : 22), body = "";
  y += 26;
  body += await line("bold", spec.kicker, LEFT, y, 25, GOLD, 0.2);
  y += 22;
  for (const runs of spec.title) {
    y += titleGap;
    body += await line("title", runs, LEFT - spec.titleSize * 0.03, y - spec.titleSize * 0.2, spec.titleSize, INK);
  }
  if (spec.sub) { y += 46; body += await line("sans", [[spec.sub]], LEFT, y - 14, 25, FAINT, 0.04); }
  y += 18;
  for (const l of lead) { y += leadGap; body += await line("serif", [[l]], LEFT, y - 14, leadSize, SOFT); }
  if (spec.brand !== false) body += await line("bold", [["♥", RED], ["♠", INK], [" 落差扑克牌占卜"]], LEFT, HEIGHT - 62, 23, INK, 0.02);
  for (const c of spec.cards) body += await drawCard(c);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    <defs><filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter></defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>
    <rect x="23" y="23" width="${WIDTH - 46}" height="${HEIGHT - 46}" rx="18" fill="none" stroke="${GOLD}" stroke-width="2" opacity=".45"/>${body}</svg>`;
  return sharp(Buffer.from(svg)).png({ palette: true, quality: 95, effort: 7 }).toBuffer();
}
