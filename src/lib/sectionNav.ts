// 页内目录的高亮:目录链接与小节用同一个 data-sec 对应,滚到哪一节就点亮哪一项。
// 侧栏目录与窄屏步骤条(SectionBar.astro)共用;小节内容重排后(解牌页)再调用一次 watchSections()。
let io: IntersectionObserver | null = null;

export function watchSections() {
  io?.disconnect();
  io = null;
  const links = document.querySelectorAll<HTMLAnchorElement>("a[data-sec]");
  if (!links.length) return;
  io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    links.forEach((a) => {
      const on = a.dataset.sec === (e.target as HTMLElement).dataset.sec;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
    });
  }), { rootMargin: "-30% 0px -60% 0px" });
  document.querySelectorAll<HTMLElement>("[data-sec]:not(a)").forEach((s) => io!.observe(s));
}

document.addEventListener("astro:page-load", watchSections);
document.addEventListener("astro:before-swap", () => { io?.disconnect(); io = null; });
