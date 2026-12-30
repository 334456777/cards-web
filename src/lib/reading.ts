/**
 * 解牌页(/reading)的分析与渲染:给出抽到的三张牌,按 txt/扑克牌占卜.txt 的解牌顺序——
 * 整体牌面 → 组合搭配 → 主牌与隐藏牌 → 其他可能的牌面 → 花色与数字 → 不同视角——把用得到的信息拼成 HTML。
 * 纯函数,不碰 DOM:浏览器(readingPage.ts)与 scripts/rendered.mjs(统计字体用字、检查标点)共用同一份输出。
 */
import { buildDeck, RANK_ORDER, SUIT_ORDER, SUIT_SYM, SUIT_CN, SUIT_CLS } from "./cards";
import type { CardData, ComboData } from "./cards";

type Suit = (typeof SUIT_ORDER)[number];
/** 隐藏牌线索:cards 是具体的牌,ranks 是只定层级、四色皆可的牌 */
interface Clue { cards: string[]; ranks: string[]; text: string }

const RANKS: readonly string[] = RANK_ORDER;
const N = RANKS.length;
const at = (c: CardData) => RANKS.indexOf(c.rank);
const uniq = <T>(a: T[]) => [...new Set(a)];

/* ── 文字片段 ── */
const sym = (s: string) => `<span class="${SUIT_CLS[s] === "r" ? "text-suit-red" : "text-ink"}">${SUIT_SYM[s]}</span>`;
const nameOf = (c: CardData) => (c.special ? c.name : `${sym(c.suit)}${c.rank}`);
const join = (cs: CardData[]) => cs.map(nameOf).join("、");
const keyOf = (s: string, r: string) => `${s}_${r}`;
const chip = (key: string) => {
  const [s, r] = key.split("_");
  return `<a href="/cards/${key}" class="rd-chip" title="${SUIT_CN[s]}${r}">${sym(s)}${r}</a>`;
};
const rankChip = (r: string) =>
  `<span class="rd-chip rd-any">${r}${SUIT_ORDER.map((s) => `<a href="/cards/${keyOf(s, r)}" title="${SUIT_CN[s]}${r}">${sym(s)}</a>`).join("")}</span>`;
const row = (label: string, body: string) => `<div class="rd-row"><dt>${label}</dt><dd>${body}</dd></div>`;
const rows = (items: string[]) => `<dl class="rd-rows">${items.join("")}</dl>`;
const aside = (pin: string, body: string) => `<aside class="rd-aside"><div class="pin">${pin}</div><div class="body">${body}</div></aside>`;
const faces = (pos: string, neg: string) =>
  `<div class="rd-face pos"><span>显义 · 一面</span><p>${pos}</p></div><div class="rd-face neg"><span>隐义 · 反面</span><p>${neg}</p></div>`;

/* ── 层级之间的关系 ── */
const RELATIONS: Record<string, string> = {
  "A|2": "A 是单点，2 是互动，也可代表阳与阴。",
  "A|K": "A 对应 K 的初始态，一头极低、一头极致；两端可以颠倒，最小的也可以大过最大的。",
  "2|Q": "2 对应 Q 的初始态，同属阴性面向，由互动走到极致的意志。",
  "3|4": "3 与 4 同属一个阶段，4 由 3 的经历、感受与思考发展而来。",
  "3|5": "5 常是 3 学习的对象，或带领它进取的人。",
  "4|5": "5 常是 4 学习的对象，或带领它进取的人。",
  "5|6": "5 仍以自我为中心，6 开始跳出自我、向万物学习。",
  "6|7": "6 是跳板，看得见 7；从 7 起便是超高阶。",
  "7|8": "7 运作在框架之中，8 理解并设计框架。",
  "8|9": "8 看不见 9，只有 9 才看得见 9。",
  "9|10": "9 是特定框架里的最强，10 是永远达不到的朝向。",
  "J|K": "J 的权力由 K 赋予，是国王手下的官位。",
  "Q|K": "Q 是阴性意志的极致，K 是阳性意志的极致；Q 的运作多借用 K 的部分权。",
};
function relation(a: CardData, b: CardData): string {
  const [x, y] = at(a) <= at(b) ? [a, b] : [b, a];
  const d = at(y) - at(x), pair = `${nameOf(x)} 与 ${nameOf(y)}：`;
  if (d === 0) return `${pair}落在同一层，差别全在花色。`;
  return pair + (RELATIONS[`${x.rank}|${y.rank}`] ?? (d === 1 ? "上下相邻的两层。" : `相隔 ${d} 层。`));
}

const LEVELS: { name: string; ranks: string[]; text: string }[] = [
  { name: "起始意识", ranks: ["A", "2"], text: "更近植物与动物的基础意识，也可以只是一个起点、一次互动。" },
  { name: "人类层级", ranks: ["3", "4", "5", "6", "7", "8", "9"], text: "占卜里多指相对的位置与阶段，不直接等于几阶的人。" },
  { name: "圆满", ranks: ["10"], text: "抽出时反而常指不圆满，或正朝向圆满。" },
  { name: "权位", ranks: ["J", "Q", "K"], text: "体系里的位置与意志，看问题里由谁做主。" },
];

/* ── 第一步:整体牌面 ── */
/** 三个不同层级是否首尾相连。十三层是循环的,Q·K·A、K·A·2 也算 */
function isRun(idx: number[]): boolean {
  const s = uniq(idx);
  return s.length === 3 && s.some((i) => s.includes((i + 1) % N) && s.includes((i + 2) % N));
}

function suitFact(ns: CardData[]): string {
  const count = SUIT_ORDER.map((s): [Suit, number] => [s, ns.filter((c) => c.suit === s).length]);
  const present = count.filter(([, n]) => n), absent = count.filter(([, n]) => !n).map(([s]) => s);
  const head = `<b>${present.map(([s, n]) => `${sym(s)} ${n} 张`).join("，")}</b>；没有出现的是 ${absent.map(sym).join(" ")}。`;
  if (ns.length < 3) return `${head}大小王不入四色，另外看。`;
  if (present.length === 1) return `${head}三张同花，朝着同一个方向走，要当成一个整体来看，而不是三张孤牌。`;
  if (present.length === 2) {
    const [main] = present.find(([, n]) => n === 2)!, [other] = present.find(([, n]) => n === 1)!;
    return `${head}两张 ${sym(main)} 带出主要的方向，一张 ${sym(other)} 与它对照。`;
  }
  return `${head}三色缺一，缺席的 ${sym(absent[0])} 同样在说话，见第二步。`;
}
function heartFact(ns: CardData[]): string {
  const h = ns.filter((c) => c.suit === "hearts" || c.suit === "spades").length, o = ns.length - h;
  const head = `<b>心之动 ${h} 张，客观存在 ${o} 张</b>。`;
  if (!o) return `${head}说的都是内心的偏向；心之动需要有对象，这个对象要回到你的问题里找。`;
  if (!h) return `${head}说的都是事物本身，已经成形的和还没成形的，没有哪一种偏向在推动。`;
  return `${head}既有内心的偏向，也有偏向所落的对象。`;
}
function yinFact(ns: CardData[]): string {
  const yang = ns.filter((c) => c.suit === "hearts" || c.suit === "clubs").length, yin = ns.length - yang;
  const head = `<b>阳 ${yang} 张，阴 ${yin} 张</b>。`;
  if (!yin) return `${head}向外、主动、看得见的一面居多。`;
  if (!yang) return `${head}向内、沉淀、尚未显化的一面居多。`;
  return `${head}颜色不等于阴阳：${sym("diamonds")} 虽红属阴，${sym("clubs")} 虽黑属阳。`;
}
function rankFact(ns: CardData[]): string {
  const idx = ns.map(at), order = `<b>${ns.map((c) => c.rank).join(" → ")}</b>。`;
  const sorted = [...ns].sort((a, b) => at(a) - at(b)), lv = uniq(idx).sort((a, b) => a - b);
  if (ns.length === 1) return `${order}只有一张落在十三层里，另外两张不入层级。`;
  if (lv.length === 1) return `${order}${ns.length === 3 ? "三" : "两"}张停在同一层，看的是不同花色在这一层的分工。`;
  if (ns.length === 3 && lv.length === 2) {
    const twin = ns.filter((c) => ns.some((d) => d !== c && d.rank === c.rank)), one = ns.find((c) => !twin.includes(c))!;
    const d = Math.abs(at(one) - at(twin[0]));
    return `${order}两张同为 ${twin[0].rank}，落在同一层；${nameOf(one)} 与它们${d === 1 ? "上下相邻" : `相隔 ${d} 层`}。`;
  }
  let way = "";
  if (ns.length === 3) {
    const [a, b, c] = idx;
    way = a < b && b < c ? "按抽出的次序，逐层上行。" : a > b && b > c ? "按抽出的次序，逐层下行。" : b > a ? "按抽出的次序，先上后下。" : "按抽出的次序，先下后上。";
  }
  if (isRun(idx)) return `${order}三层首尾相连，是一条顺子，可以当成一个连续的过程来读。${lv[2] - lv[0] === 2 ? way : ""}`;
  const span = lv.at(-1)! - lv[0];
  if (ns.length === 2) return `${order}两张${span === 1 ? "上下相邻" : `相隔 ${span} 层`}。`;
  const [low, up] = lv[1] - lv[0] >= lv[2] - lv[1] ? [sorted[0], sorted[1]] : [sorted[1], sorted[2]];
  const tie = lv[1] - lv[0] === lv[2] - lv[1];
  return `${order}从最低到最高跨了 ${span} 层，${tie ? "两段落差一样大" : `落差最大的一段在 ${low.rank} 与 ${up.rank} 之间`}。${way}`;
}
function levelFact(ns: CardData[]): string {
  return LEVELS.filter((l) => ns.some((c) => l.ranks.includes(c.rank)))
    .map((l) => `<b>${l.name}</b>（${uniq(ns.filter((c) => l.ranks.includes(c.rank)).map((c) => c.rank)).join("、")}）：${l.text}`).join("<br>");
}

/** 牌面图:四色 × 十三层,实心是抽到的牌(数字为第几张),虚线是隐藏牌线索 */
function boardMap(cards: CardData[], clues: Clue[]): string {
  const hidden = new Set([...clues.flatMap((c) => c.cards), ...clues.flatMap((c) => c.ranks).flatMap((r) => SUIT_ORDER.map((s) => keyOf(s, r)))]);
  const cells = SUIT_ORDER.map((s) => `<span class="h">${sym(s)}</span>` + RANKS.map((r) => {
    const i = cards.findIndex((c) => c.key === keyOf(s, r));
    if (i >= 0) return `<span class="on ${SUIT_CLS[s]}">${i + 1}</span>`;
    return `<span class="${hidden.has(keyOf(s, r)) ? "maybe" : "off"}"></span>`;
  }).join("")).join("");
  return `<figure class="rd-map">
    <div class="grid" role="img" aria-label="牌面图：抽到 ${cards.map((c) => c.name).join("、")}"><span></span>${RANKS.map((r) => `<span class="h">${r}</span>`).join("")}${cells}</div>
    <figcaption><span><i class="on"></i>抽到的牌，数字是第几张</span>${hidden.size ? `<span><i class="maybe"></i>隐藏牌线索，见第三步</span>` : ""}</figcaption>
  </figure>`;
}

/* ── 第三步:主牌与隐藏牌 ── */
function mainFact(ns: CardData[], jokers: CardData[]): string {
  const extra = jokers.length ? `${join(jokers)}可以单独看，也可以叠加在别的牌上。` : "";
  if (ns.length < 2) return `大小王占了两张，主次不按常理分，先从 ${join(ns)} 读起。${extra}`;
  const twin = ns.filter((c) => ns.some((d) => d !== c && d.rank === c.rank));
  const mate = ns.filter((c) => ns.some((d) => d !== c && d.suit === c.suit));
  const rest = (g: CardData[]) => ns.filter((c) => !g.includes(c));
  const against = (g: CardData[]) => (rest(g).length ? `${join(rest(g))} 用来对照。` : "");
  if (twin.length === 3) return `三张同为 ${twin[0].rank}，整组就是主牌，不必再分主次。`;
  if (twin.length) return `两张 ${twin[0].rank} 最显眼，可以先当主牌组；${against(twin)}${extra}`;
  if (mate.length === 3) return `三张同花，整组来看，不急着分主次。`;
  if (mate.length) return `${join(mate)} 同花${Math.abs(at(mate[0]) - at(mate[1])) === 1 ? "又相连" : ""}，可以先当主牌组；${against(mate)}${extra}`;
  return `花色和数字都不重样，主次不明显。哪一张最贴近你的问题，就先从哪一张读起，也可以不分主次。${extra}`;
}

function findClues(ns: CardData[]): Clue[] {
  const clues: Clue[] = [], drawn = new Set(ns.map((c) => c.key));
  const seen = (cards: string[], ranks: string[]) => clues.some((c) => c.cards.join() === cards.join() && c.ranks.join() === ranks.join());
  const add = (cards: string[], ranks: string[], text: string) => {
    cards = cards.filter((k) => !drawn.has(k));
    if ((cards.length || ranks.length) && !seen(cards, ranks)) clues.push({ cards, ranks, text });
  };
  const idx = ns.map(at), lv = uniq(idx).sort((a, b) => a - b);

  // 同数:补齐四色
  for (const r of uniq(ns.map((c) => c.rank))) {
    const same = ns.filter((c) => c.rank === r);
    if (same.length > 1) add(SUIT_ORDER.map((s) => keyOf(s, r)), [], same.length === 3
      ? `三张 ${r} 只缺一色，缺的那张最容易被联想到。` : `两张 ${r} 容易带出另外两张，凑成四张 ${r}。`);
  }
  // 三层相连、两张同花:补成同花顺
  if (isRun(idx)) for (const s of SUIT_ORDER) {
    const same = ns.filter((c) => c.suit === s), odd = ns.find((c) => c.suit !== s);
    if (same.length === 2 && odd) add([keyOf(s, odd.rank)], [], `三层相连，又有两张 ${sym(s)}，很容易联想到 ${sym(s)}${odd.rank}，凑成一条同花顺。`);
  }
  // 同花:中间连成一线
  for (const s of SUIT_ORDER) {
    const i = ns.filter((c) => c.suit === s).map(at).sort((a, b) => a - b);
    if (i.length < 2) continue;
    const between = RANKS.slice(i[0] + 1, i.at(-1)).filter((_, k) => !i.includes(i[0] + 1 + k)).map((r) => keyOf(s, r));
    add(between, [], `${sym(s)}${RANKS[i[0]]} 到 ${sym(s)}${RANKS[i.at(-1)!]} 同花，中间${between.length === 1 ? "这一张可以连上" : `的 ${between.length} 张可以连成一线`}${i.length === 3 && between.length > 1 ? "，整条线都可以当成藏在其中的牌" : between.length > 3 ? "，多在解到更高百分比时才用得上" : ""}。`);
  }
  // 只隔一层:补上中间那层(循环,Q 与 A 之间是 K)
  for (const i of lv) {
    const j = (i + 2) % N, mid = RANKS[(i + 1) % N];
    if (!lv.includes(j) || lv.includes((i + 1) % N)) continue;
    const s = SUIT_ORDER.find((x) => drawn.has(keyOf(x, RANKS[i])) && drawn.has(keyOf(x, RANKS[j])));
    if (s) add([keyOf(s, mid)], [], `${sym(s)}${RANKS[i]} 与 ${sym(s)}${RANKS[j]} 只隔一层，${sym(s)}${mid} 正好在中间。`);
    else add([], [mid], `${RANKS[i]} 与 ${RANKS[j]} 只隔一层，很容易联想到 ${mid}；是哪一色，看问题的语境。`);
  }
  // 三张落在五层之内、有一处连缺两层:补成顺子
  if (lv.length === 3 && lv[2] - lv[0] === 4 && Math.max(lv[1] - lv[0], lv[2] - lv[1]) === 3) {
    const gap = RANKS.slice(lv[0], lv[2] + 1).filter((r) => !lv.includes(RANKS.indexOf(r)));
    add([], gap, `三张落在五层之内，补上 ${gap.join("、")} 就是一条完整的顺子。`);
  }
  return clues;
}

/* ── 第四步:其他可能的牌面 ── */
/** 8 是变牌:顺着另外两张牌找最简单的变法 */
function wildFact(eight: CardData, others: CardData[]): string {
  const tail = "变牌前后的含义可以叠加；也可以不变，只代表框架、规则与无限的可能。";
  const head = `${nameOf(eight)} 是变牌，会顺着整体牌面有规律地变。`;
  if (others.some((c) => c.special || c.rank === "8")) return `${head}这一组里还有${others.some((c) => c.special) ? "大小王" : "另一张 8"}，怎么变都可以，跟着问题的语境走。${tail}`;
  const [a, b] = others, suit = a.suit === b.suit ? a.suit : null;
  const show = (r: string) => (suit ? `${sym(suit)}${r}` : r), d = Math.abs(at(a) - at(b));
  if (d === 0) return `${head}另外两张同为 ${a.rank}，这里最简单的是变成第三张 ${a.rank}。${tail}`;
  const lo = Math.min(at(a), at(b)), hi = Math.max(at(a), at(b));
  let to: string[] = [];
  if (d === 1) to = [RANKS[(lo + N - 1) % N], RANKS[(hi + 1) % N]];
  else if (d === N - 1) to = [RANKS[1], RANKS[N - 2]];
  else if (d === N - 2) to = [RANKS[(hi + 1) % N]];
  else if (d <= 4) to = RANKS.slice(lo + 1, hi);
  const near = `${nameOf(a)} 与 ${nameOf(b)}`, which = suit ? "" : "，哪一色看语境";
  // 8 本来就在这个位置上,不变也说得通
  if (to.includes("8")) {
    const alt = to.filter((r) => r !== "8").map(show).join(" 或 ");
    return `${head}不过 8 本来就接得上 ${near}，可以先不变${alt ? `；要变的话，最简单的是 ${alt}${which}` : ""}。${tail}`;
  }
  if (to.length) return `${head}顺着 ${near}，这里最简单的是变成 ${to.map(show).join(" 或 ")}${which}。${tail}`;
  return suit
    ? `${head}另外两张都是 ${sym(suit)}，最简单的是跟着变成 ${sym(suit)}，具体是哪一层看语境。${tail}`
    : `${head}另外两张离得远、花色也不同，没有明显的变法，可以先不变。${tail}`;
}
function positionFact(ns: CardData[]): string {
  const s = [...ns].sort((a, b) => at(a) - at(b)), lv = uniq(s.map(at));
  if (lv.length === 1) return `三张同在一层，没有高低落差，差别全在花色上。`;
  const low = s.filter((c) => at(c) === lv[0]), top = s.filter((c) => at(c) === lv.at(-1));
  const mid = s.filter((c) => !low.includes(c) && !top.includes(c));
  return `把数字先放下，只看相对的高低：${join(low)} 在下，${mid.length ? `${join(mid)} 居中，` : ""}${join(top)} 在上。牌面出现 ${(mid[0] ?? top[0]).rank}，不一定就是 ${(mid[0] ?? top[0]).rank}，要看它与别的牌之间的落差；换一个对象来比，落差也会跟着变。`;
}
function arrayFact(ns: CardData[]): string {
  const rs = uniq(ns.map((c) => c.rank));
  let t = `解到很高的百分比时，一组牌还会展开成阵列：这里是${rs.map((r) => `四张 ${r}`).join("、")}。`;
  const [s1, s2, s3] = ns.map((c) => c.suit), rest = SUIT_ORDER.find((s) => ![s1, s2, s3].includes(s));
  if (ns.length === 3 && rs.length > 1 && uniq([s1, s2, s3]).length === 3 && rest) {
    const sets = [[s3, rest, s2], [s2, s1, rest], [rest, s3, s1]];
    t += `其中叠着 ${sets.map((g) => g.map((s, i) => `${sym(s)}${ns[i].rank}`).join(" ")).join("，")} 这样的牌组，每一组都能再解一遍。`;
  }
  return t;
}

/* ── 拼页 ── */
export const STEPS = [
  { id: "s1", short: "整体", title: "整体牌面", sub: "先看三张合起来是什么样子", brief: "花色怎样分布，数字是相连、相同，还是隔得很远。" },
  { id: "s2", short: "组合", title: "组合搭配", sub: "两两一组，再看三张一组", brief: "花色两两相遇会生出新的状态，缺席的花色也在说话。" },
  { id: "s3", short: "隐藏", title: "主牌与隐藏牌", sub: "看得见的，与被你联想到的", brief: "哪几张最显眼，又让你联想到哪些没有抽出来的牌。" },
  { id: "s4", short: "可能", title: "其他可能的牌面", sub: "变牌 · 相对落差 · 阵列", brief: "变牌会变成什么，换一个相对的位置再看一遍。" },
  { id: "s5", short: "单张", title: "花色与数字", sub: "一张一张看：花色面 × 数字面", brief: "逐张拆成花色面与数字面，显义与隐义放在一起。" },
  { id: "s6", short: "语境", title: "不同视角", sub: "回到你的问题，此刻偏向哪一面", brief: "同一张牌的两面同时成立，由问题的语境决定偏向。" },
] as const;

const section = (n: number, body: string) => `<section id="${STEPS[n].id}" data-sec="${STEPS[n].id}" class="rd-sec">
  <div class="flex items-start gap-[18px] mb-[22px]">
    <span class="font-serif font-black text-[50px] leading-[0.9] text-gold opacity-55 shrink-0 tracking-[-0.02em]">0${n + 1}</span>
    <div>
      <h2 class="font-serif font-black text-[clamp(26px,8vw,34px)] leading-[1.15]">${STEPS[n].title}</h2>
      <div class="font-sans text-sm text-ink-faint mt-[6px] tracking-[0.04em] font-medium">${STEPS[n].sub}</div>
    </div>
  </div>
  ${body}
</section>`;

function comboCard(d: ComboData, right: string, extra = ""): string {
  return `<div class="rd-card${d.warn ? " warn" : ""}">
    <div class="rd-keys">${d.suits.map(sym).join(`<span class="plus">+</span>`)}<b>${d.name}</b></div>
    <div class="rd-pairs">${right}</div>
    ${extra}${faces(d.pos, d.neg)}
  </div>`;
}

export interface Reader { cards: ReadonlyMap<string, CardData>; render(keys: string[]): string }

export async function createReader(): Promise<Reader> {
  const deck = await buildDeck();
  const byKey = new Map(deck.map((c) => [c.key, c]));
  const combos = uniq(deck.flatMap((c) => c.combos));
  const comboOf = (suits: string[]) => { const k = [...suits].sort().join(); return combos.find((c) => [...c.suits].sort().join() === k); };

  function pairings(cards: CardData[], ns: CardData[], jokers: CardData[]): string {
    const out: string[] = [];
    // 花色组合相同的两两牌并成一格,免得同一段文字重复出现
    const groups = new Map<ComboData, [CardData, CardData][]>();
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
      const d = comboOf([ns[i].suit, ns[j].suit])!;
      groups.set(d, [...(groups.get(d) ?? []), [ns[i], ns[j]]]);
    }
    for (const [d, pairs] of groups) {
      const same = pairs.filter(([a, b]) => a.rank === b.rank).map(([a, b]) => {
        const p = a.rankPairs.find((x) => x.suits.includes(b.suit));
        return p ? `<p class="rd-same"><b>${nameOf(a)} + ${nameOf(b)}</b>${p.text}</p>` : "";
      }).join("");
      out.push(comboCard(d, pairs.map(([a, b]) => `<span>${relation(a, b)}</span>`).join(""), same));
    }
    if (ns.length === 3 && uniq(ns.map((c) => c.suit)).length === 3) {
      out.push(comboCard(comboOf(ns.map((c) => c.suit))!, `<span>三张一组：${join(ns)}</span>`));
    }
    if (jokers.length) out.push(`<div class="rd-card">
      <div class="rd-keys">${jokers.map((j) => `<span class="${j.cls === "r" ? "text-suit-red" : "text-ink"}">★</span>`).join("")}<b>${jokers.map((j) => j.name).join(" + ")}</b></div>
      <div class="rd-pairs"><span>大小王不与花色组合同列。</span></div>
      <p class="rd-note">${jokers.length === 2 ? "两张不分开看，都同时代表混沌与有序。" : "混沌与有序本是同一存在。"}把它叠加在${ns.length === 2 ? `${join(ns)} 的组合` : ` ${join(ns)} `}上再问一遍：这里是正要开始，还是归零重来？</p>
    </div>`);

    // 三张同数:原文以「缺一色」描述的牌组,文字存在缺色对应的那张牌上(缺♠→红桃 · 缺♥→黑桃 · 缺♣→方块 · 缺♦→梅花)
    let trio = "";
    if (cards.length === 3 && ns.length === 3 && uniq(ns.map((c) => c.rank)).length === 1) {
      const lack = SUIT_ORDER.find((s) => !ns.some((c) => c.suit === s))!;
      const host = { spades: "hearts", hearts: "spades", clubs: "diamonds", diamonds: "clubs" }[lack];
      trio = `<div class="rd-card rd-trio">
        <div class="rd-keys">${ns.map((c) => sym(c.suit)).join("")}<b>三张 ${ns[0].rank} · 缺 ${sym(lack)}</b></div>
        ${detail(byKey.get(keyOf(host, ns[0].rank))!)}
      </div>`;
    }
    return `<div class="rd-cards">${trio}${out.join("")}</div>`;
  }

  /** 补注、综合特点与优势 / 劣势清单 */
  function detail(c: CardData): string {
    const list = (items: string[], mark: string, cls: string, label: string) => items.length
      ? `<div class="rd-list ${cls}"><span>${label}</span><ul>${items.map((t) => `<li><i>${mark}</i><span>${t}</span></li>`).join("")}</ul></div>` : "";
    return (c.note ? `<p class="rd-note">${c.note}</p>` : "")
      + (c.traits.length ? `<div class="rd-tags">${c.traits.map((t) => `<span>${t}</span>`).join("")}</div>` : "")
      + (c.merits.length || c.flaws.length ? `<div class="rd-lists">${list(c.merits, "＋", "pos", "优势")}${list(c.flaws, "－", "neg", "劣势")}</div>` : "");
  }

  function single(c: CardData, i: number): string {
    const more = detail(c);
    return `<article class="rd-single">
      <a href="/cards/${c.key}" class="rd-img"><img src="/cards_svg/${c.key}.svg" alt="${c.name}" loading="lazy" /></a>
      <div class="min-w-0">
        <div class="font-sans text-[12.5px] text-gold font-bold tracking-[0.1em]">第${"一二三"[i]}张</div>
        <h3 class="font-serif font-bold text-[25px] leading-[1.3]">${c.name}</h3>
        <div class="font-sans text-[13px] text-ink-faint mb-[10px]">${c.tags.join(" · ")}</div>
        <p class="rd-synth">${c.synth}</p>
        <div class="rd-two">
          <div class="pos"><span>显义</span><p><b>花色面</b>${c.suitPos}</p><p><b>数字面</b>${c.numPos}</p></div>
          <div class="neg"><span>隐义</span><p><b>花色面</b>${c.suitNeg}</p><p><b>数字面</b>${c.numNeg}</p></div>
        </div>
        ${more ? `<details><summary>补注、特点与优劣势</summary>${more}</details>` : ""}
        <a href="/cards/${c.key}" class="rd-link">翻开${c.name}单卡页 →</a>
      </div>
    </article>`;
  }

  function context(cards: CardData[]): string {
    const side = (i: number, lean: "pos" | "neg", label: string, text: string) =>
      `<button type="button" class="rd-lean ${lean}" data-card="${i}" data-lean="${lean}" aria-pressed="false"><span>${label}</span>${text}</button>`;
    return `<p class="rd-q" id="rdEcho" hidden></p>
      <p class="mb-[18px] text-ink-soft">对每张牌问一句：在这个问题里，它此刻偏显义，还是偏隐义？点一下做个标记，再点一次取消；两面都说得通，就让它们叠加着。</p>
      <div class="rd-leans">${cards.map((c, i) => `<div class="rd-leanrow"><b>${nameOf(c)}</b>
        ${side(i, "pos", "偏显义", c.sup.pos.replace(/^在某个语境里：\s*/, ""))}
        ${side(i, "neg", "偏隐义", c.sup.neg.replace(/^换个语境：\s*/, ""))}</div>`).join("")}</div>
      <h3 class="font-serif font-bold text-[21px] mt-[34px] mb-[6px]">换个视角，再解一遍</h3>
      ${rows([
        row("换主体", "把主体从自己换成对方或旁观者。同一件事，当事人看是偏向，旁观者看只是存在，花色就跟着变了。"),
        row("正与反", "它说「有」，也要问一遍「没有」。♣5 可以是有专长，也可以是专长欠缺；红桃不一定正面，黑桃不一定负面。"),
        row("换精度", "60–70% 先抓住主轴，80–90% 开始细化、分出层次，92% 以上每多几个百分比都要重新拆解。解到哪里，由问题决定。"),
      ])}
      ${aside("没有标准答案", "同一组牌，不同的人会解出不同的内容，对应不同的百分比，并不代表谁错了。这一页只把线索放在一起，<em>怎么解由你决定</em>。")}
      <button type="button" class="rd-again" data-clear>清空，换一组</button>`;
  }

  return {
    cards: byKey,
    render(keys) {
      const cards = keys.map((k) => byKey.get(k)!);
      const ns = cards.filter((c) => !c.special), jokers = cards.filter((c) => c.special);
      const clues = findClues(ns);
      const eights = ns.filter((c) => c.rank === "8");
      const jokerRow = jokers.length ? [row(jokers.length === 2 ? "大小王" : jokers[0].name, "不入四色与十三层，含义最灵活，甚至不按常理出牌。既是创始的起点，也是归零的回归。")] : [];
      return `<div class="rd-layout">
        <nav class="rd-nav secbar" aria-label="解牌步骤">
          <div class="rd-hand" aria-hidden="true">${cards.map((c) => `<img src="/cards_svg/${c.key}.svg" alt="" />`).join("")}</div>
          <ol>${STEPS.map((s) => `<li><a href="#${s.id}" data-sec="${s.id}"><span class="long">${s.title}</span><span class="short">${s.short}</span></a></li>`).join("")}</ol>
        </nav>
        <div class="min-w-0">
          ${section(0, `<div class="rd-overall">${rows([
            row("花色", suitFact(ns)), row("心与物", heartFact(ns)), row("阴阳", yinFact(ns)), row("数字与牌序", rankFact(ns)), row("层级", levelFact(ns)), ...jokerRow,
          ])}${boardMap(cards, clues)}</div>`)}
          ${section(1, pairings(cards, ns, jokers))}
          ${section(2, rows([
            row("主牌", mainFact(ns, jokers)),
            row("隐藏牌", clues.length
              ? `<ul class="rd-clues">${clues.map((c) => `<li><div>${c.cards.map(chip).join("")}${c.ranks.map(rankChip).join("")}</div><p>${c.text}</p></li>`).join("")}</ul>`
              : "没有明显的隐藏牌。可以先留意没有出现的花色，或者只就这三张来解。"),
          ]) + aside("既有又无", "隐藏牌既可以出现，也可以不出现；可能是关键的牌，也可能不是。上面是按同数、同花、顺子推出来的线索，<em>哪一张接得上你的问题，才算数</em>。你自己先联想到的牌，也一并算进来。"))}
          ${section(3, rows([
            ...eights.map((c) => row("变牌", wildFact(c, cards.filter((x) => x !== c)))),
            ...(jokers.length ? [row("叠加", `${join(jokers)}可以叠加在任何一张牌上，也可以当作正要开始或归零重来，再把其余的牌重看一遍。`)] : []),
            ...(ns.length === 3 ? [row("相对落差", positionFact(ns))] : []),
            row("牌组阵列", arrayFact(ns)),
          ]))}
          ${section(4, `<div class="rd-singles">${cards.map(single).join("")}</div>`)}
          ${section(5, context(cards))}
        </div>
      </div>`;
    },
  };
}

/** 一组覆盖全部分支与全部牌面文字的三张牌,供 scripts/rendered.mjs 统计用字、检查标点 */
export function sampleHands(): string[][] {
  const k = (s: string) => s.split(" ").map((x) => (x === "★" ? "joker_red" : x === "☆" ? "joker_black" : `${{ h: "hearts", s: "spades", d: "diamonds", c: "clubs" }[x[0]]}_${x.slice(1)}`));
  return [
    ...RANKS.flatMap((r) => SUIT_ORDER.map((lack) => SUIT_ORDER.filter((s) => s !== lack).map((s) => keyOf(s, r)))),
    ...["h6 h7 d8", "h10 sK dK", "sQ d8 dA", "h8 s4 s5", "s10 h2 c5", "h2 s4 h5", "hA h10 hK", "s4 d4 s8", "c8 h6 d10", "d2 d5 c8", "d3 dA d8", "hJ c8 cK", "cA hK h8", "h8 s8 c3",
      "sQ h2 cQ", "h3 d5 sJ", "h3 d7 h6", "sA cK c5", "h2 d3 s6", "s2 d5 s6", "h9 s10 cA", "d3 h4 c9", "c5 d6 h9", "s7 h8 d9", "hQ dK cA", "cK d2 hA", "hJ sQ cK", "sJ h10 d9",
      "★ h6 h8", "☆ s3 d10", "★ ☆ c8", "★ h5 s5", "c4 ★ s8", "★ hA dK",
      "hA h2 sA", "hA h6 h8", "hA h8 s10", "hA h5 h8", "hA s8 c5", "hA s2 ★", "h5 h9 d8", "h6 s8 s9"].map(k),
  ];
}
