// 解牌页的交互:选三张牌、记下问题、标记偏向。抽到的牌写在地址栏(/reading?cards=hearts_6,hearts_7,diamonds_8),
// 后退 / 刷新 / 分享都能还原;问题与偏向只存在 sessionStorage,不进地址栏。
// sessionStorage 里也记着这组牌:去了别的页再从导航回来(地址里没有牌),接着上次那一组,直到按「清空」或关掉标签页。
import type { TransitionBeforeSwapEvent } from "astro:transitions/client";
import { createReader, type Reader } from "./reading";
import { watchSections } from "./sectionNav";

const KEY = "reading";
type Lean = "" | "pos" | "neg";
interface Saved { cards: string; question: string; lean: Lean[] }
type Slots = (string | null)[];

const isReading = (path: string) => /^\/reading\/?$/.test(path);
const $ = <T extends HTMLElement = HTMLElement>(doc: Document, id: string) => doc.getElementById(id) as T | null;

let reader: Reader | null = null;
const ready = createReader().then((r) => (reader = r));

function parse(search: string, r: Reader): Slots {
  const keys = (new URLSearchParams(search).get("cards") ?? "").split(",").slice(0, 3);
  return [0, 1, 2].map((i) => (r.cards.has(keys[i]) && keys.indexOf(keys[i]) === i ? keys[i] : null));
}
const toSearch = (slots: Slots) => (slots.some(Boolean) ? `?cards=${slots.map((k) => k ?? "").join(",")}` : "");

/** 这次要显示的牌:地址里写了就按地址,没写就接着上次那一组。问题与偏向只跟着同一组牌走 */
function restore(search: string, r: Reader): { slots: Slots; saved: Saved } {
  let last: Saved | null = null;
  try { last = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null; } catch {}
  const slots = parse(new URLSearchParams(search).has("cards") ? search : last?.cards ?? "", r), cards = toSearch(slots);
  return { slots, saved: last?.cards === cards ? last : { cards, question: "", lean: ["", "", ""] } };
}
// 隐私模式等场景下 sessionStorage 可能不可用,此时只是刷新后不保留
function remember(s: Saved) {
  try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

/** 把选牌区画成 slots 的样子;active 为正在选的位置,null 时收起选牌表 */
function paintPicker(doc: Document, slots: Slots, active: number | null, r: Reader) {
  doc.querySelectorAll<HTMLButtonElement>(".rd-slot").forEach((el, i) => {
    const card = slots[i] ? r.cards.get(slots[i]!)! : null, nth = `第${"一二三"[i]}张`;
    const img = el.querySelector("img")!;
    img.hidden = !card;
    // 牌没换就不重设地址:重设会打断正在加载的图片
    const src = card ? `/cards_svg/${card.key}.svg` : null;
    if (card && img.getAttribute("src") !== src) { img.src = src!; img.alt = card.name; }
    el.classList.toggle("on", active === i);
    el.classList.toggle("filled", !!card);
    el.setAttribute("aria-label", card ? `${nth}：${card.name}，点按更换` : `${nth}：未选`);
    el.querySelector(".name")!.textContent = card ? card.name : active === i ? "正在选" : "未选";
  });
  doc.querySelectorAll<HTMLButtonElement>(".rd-pick").forEach((b) => {
    const i = slots.indexOf(b.dataset.key!);
    b.classList.toggle("on", i >= 0);
    b.setAttribute("aria-pressed", i >= 0 ? "true" : "false");
  });
  $(doc, "rdPicker")!.hidden = active === null;
  $(doc, "rdClear")!.hidden = !slots.some(Boolean);
}

/** 问法提示:按说法判断这个问题是否需要换个问法(占卜守则「编程问题」),先匹配到的为准。不认「么」,免得误中「什么」「怎么」 */
const ASK: [hint: string, re: RegExp][] = [
  ["decide", /该不该|应不应该|要不要|可不可以|可否|行不行|好不好|选哪|哪个(?:更|比较)?好|选.{0,12}还是|(?:可以|应该|该|要|值得)[^，。；！？?]{0,20}吗/],
  ["future", /会不会|能不能|能否|什么时候|何时|几时|多久|(?:会|能)[^，。；！？?]{0,20}吗/],
  ["yesno", /是不是|是否|对不对|多少|几成|百分之|概率|吗\s*[？?]?\s*$/],
];

function paintNotes(doc: Document, saved: Saved) {
  const hint = ASK.find(([, re]) => re.test(saved.question))?.[0] ?? "";
  $(doc, "rdAsk")!.classList.toggle("warn", !!hint);
  doc.querySelectorAll<HTMLElement>("#rdAsk [data-hint]").forEach((el) => { el.hidden = el.dataset.hint !== hint; });
  const echo = $(doc, "rdEcho");
  if (echo) {
    echo.hidden = !saved.question.trim();
    echo.textContent = `你问的是：${saved.question.trim()}`;
  }
  doc.querySelectorAll<HTMLButtonElement>(".rd-lean").forEach((b) => {
    b.setAttribute("aria-pressed", saved.lean[Number(b.dataset.card)] === b.dataset.lean ? "true" : "false");
  });
}

function paintResult(doc: Document, slots: Slots, r: Reader) {
  const full = slots.every(Boolean);
  $(doc, "rdOutline")!.hidden = full;
  $(doc, "rdResult")!.innerHTML = full ? r.render(slots as string[]) : "";
}

const firstEmpty = (slots: Slots) => { const i = slots.indexOf(null); return i < 0 ? null : i; };

function paintAll(doc: Document, search: string, r: Reader) {
  const { slots, saved } = restore(search, r);
  $<HTMLInputElement>(doc, "rdQuestion")!.value = saved.question;
  paintPicker(doc, slots, firstEmpty(slots), r);
  paintResult(doc, slots, r);
  paintNotes(doc, saved);
}

// 从别的页来到解牌页:换页前就在新文档上排好,路由随后恢复滚动位置时页面高度已正确
let painted = false;
document.addEventListener("astro:before-swap", (e) => {
  const { to, newDocument } = e as TransitionBeforeSwapEvent;
  painted = !!reader && isReading(to.pathname);
  if (painted) paintAll(newDocument, to.search, reader!);
});

async function init() {
  if (!isReading(location.pathname) || !$(document, "rd")) return;
  const r = await ready;
  const root = $(document, "rd");
  if (!root || !isReading(location.pathname)) return; // 等数据时已经离开

  if (!painted) {
    // 刷新 / 直接打开:内容排出来之后再放回滚动位置
    const y = history.state?.scrollY ?? scrollY;
    paintAll(document, location.search, r);
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: "instant" });
    else if (y) scrollTo({ left: 0, top: y, behavior: "instant" });
  }
  painted = false;
  let { slots, saved } = restore(location.search, r);
  let active = firstEmpty(slots);
  remember(saved);
  // 接着上次那一组时,地址也补上,刷新与分享才一致。保留 history.state:路由靠它记录历史序号与滚动位置
  const syncUrl = () => history.replaceState(history.state, "", location.pathname + toSearch(slots) + location.hash);
  if (location.search !== toSearch(slots)) syncUrl();
  watchSections();

  /** 牌变了:更新地址栏、选牌区与解牌内容 */
  function change(next: Slots, to: number | null) {
    const question = saved.question;
    slots = next; active = to;
    saved = { cards: toSearch(slots), question, lean: ["", "", ""] };
    remember(saved);
    syncUrl();
    paintPicker(document, slots, active, r);
    paintResult(document, slots, r);
    paintNotes(document, saved);
    watchSections();
    if (active === null) {
      // 选满三张,选牌表收起:回到三张牌的位置,焦点交给解牌内容
      $(document, "rdHand")!.scrollIntoView();
      $(document, "rdResult")!.focus({ preventScroll: true });
    }
  }

  root.addEventListener("click", (e) => {
    const t = e.target as Element;
    const slot = t.closest<HTMLElement>(".rd-slot"), pick = t.closest<HTMLElement>(".rd-pick");
    const example = t.closest<HTMLElement>("[data-example]"), lean = t.closest<HTMLElement>(".rd-lean");
    if (slot) {
      const i = Number(slot.dataset.i);
      active = active === i ? firstEmpty(slots) : i;
      paintPicker(document, slots, active, r);
    } else if (pick) {
      const key = pick.dataset.key!, had = slots.indexOf(key), next = [...slots];
      if (had >= 0) { next[had] = null; change(next, had); return; } // 再点一次:拿掉这张
      next[active ?? 0] = key;
      change(next, firstEmpty(next));
    } else if (example) {
      const next = example.dataset.example!.split(",");
      change(next, null);
    } else if (t.closest("[data-clear]")) {
      saved.question = "";
      $<HTMLInputElement>(document, "rdQuestion")!.value = "";
      change([null, null, null], 0);
      // 从结果末尾清空时页面一下变短:回到三张牌,焦点落在第一张上
      $(document, "rdHand")!.scrollIntoView();
      root.querySelector<HTMLElement>(".rd-slot")!.focus({ preventScroll: true });
    } else if (lean) {
      const i = Number(lean.dataset.card), v = lean.dataset.lean as Lean;
      saved.lean[i] = saved.lean[i] === v ? "" : v;
      remember(saved);
      paintNotes(document, saved);
    }
  });
  // 回车:收起手机键盘
  $(document, "rdQuestion")!.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) (e.target as HTMLElement).blur(); });
  $<HTMLInputElement>(document, "rdQuestion")!.addEventListener("input", (e) => {
    saved.question = (e.target as HTMLInputElement).value;
    remember(saved);
    paintNotes(document, saved);
  });
}
document.addEventListener("astro:page-load", init);
