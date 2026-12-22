// 牌库筛选:条件写在地址栏(/library?suit=hearts&type=court),后退 / 刷新 / 分享都能还原;
// 另在 sessionStorage 记一份,供单卡页面包屑的「牌库」链接带着条件返回。
// 牌库页与单卡页都引入本模块:即使从单卡页刷新后再后退,还原逻辑也已就位。
import type { TransitionBeforeSwapEvent } from "astro:transitions/client";

const KEY = "library-search";
const GROUPS = ["suit", "type"] as const;

const isLibrary = (path: string) => /^\/library\/?$/.test(path);
const isCard = (path: string) => path.startsWith("/cards/");

// 隐私模式等场景下 sessionStorage 可能不可用,此时只是面包屑不带条件
function remember(search: string) {
  try { sessionStorage.setItem(KEY, search); } catch {}
}
function recall(): string {
  try { return sessionStorage.getItem(KEY) ?? ""; } catch { return ""; }
}

/** 按查询串筛选 doc 里的牌库,返回规整后的查询串(去掉「全部」与无效值) */
function applyFilter(doc: Document, search: string): string {
  const params = new URLSearchParams(search);
  const kept = new URLSearchParams();
  const value = { suit: "all", type: "all" };
  for (const g of GROUPS) {
    const chips = [...doc.querySelectorAll<HTMLElement>(`.chip[data-${g}]`)];
    const want = params.get(g);
    if (want && chips.some((c) => c.dataset[g] === want)) value[g] = want;
    chips.forEach((c) => c.classList.toggle("on", c.dataset[g] === value[g]));
    if (value[g] !== "all") kept.set(g, value[g]);
  }

  let n = 0;
  doc.querySelectorAll<HTMLElement>(".suitsec").forEach((sec) => {
    let any = false;
    sec.querySelectorAll<HTMLElement>(".ccell").forEach((c) => {
      const show =
        (value.suit === "all" || c.dataset.suit === value.suit) &&
        (value.type === "all" || (c.dataset.types ?? "").split(" ").includes(value.type));
      c.style.display = show ? "" : "none";
      if (show) { n++; any = true; }
    });
    sec.style.display = any ? "" : "none";
  });
  const resultN = doc.getElementById("resultN");
  if (resultN) resultN.textContent = String(n);
  doc.getElementById("empty")?.classList.toggle("hidden", n > 0);

  const s = kept.toString();
  return s ? `?${s}` : "";
}

// 换页前就在新文档上筛好:路由随后恢复滚动位置时页面高度已正确,也不会闪现全部牌
document.addEventListener("astro:before-swap", (e) => {
  const { to, newDocument } = e as TransitionBeforeSwapEvent;
  if (isLibrary(to.pathname)) applyFilter(newDocument, to.search);
});

// 刷新 / 直接打开时没有换页事件:脚本一执行就筛好,再放回滚动位置(隐藏上方的牌会让浏览器的滚动锚定挪走视口)
if (isLibrary(location.pathname) && location.search) {
  const y = history.state?.scrollY ?? scrollY;
  applyFilter(document, location.search);
  scrollTo({ left: 0, top: y, behavior: "instant" });
}

document.addEventListener("astro:page-load", () => {
  if (isLibrary(location.pathname)) {
    remember(applyFilter(document, location.search));
    document.querySelectorAll<HTMLElement>(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const params = new URLSearchParams(location.search);
        for (const g of GROUPS) if (chip.dataset[g]) params.set(g, chip.dataset[g]!);
        const search = applyFilter(document, params.toString());
        // 保留 history.state:路由靠它记录历史序号与滚动位置
        history.replaceState(history.state, "", location.pathname + search);
        remember(search);
      });
    });
  } else if (isCard(location.pathname)) {
    document.querySelector("[data-library-back]")?.setAttribute("href", "/library" + recall());
  } else {
    remember(""); // 去了别的页面,这一趟浏览结束
  }
});
