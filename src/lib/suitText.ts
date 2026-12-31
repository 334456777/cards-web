/** 给文字里的花色符号上色:♥♦ 复古红,♠♣ 墨色。返回 HTML,配合 set:html 使用;传入的文字可含 <b> 等标记。 */
export const suitText = (text: string) =>
  text.replace(/[♥♦]/g, '<span class="r">$&</span>').replace(/[♠♣]/g, '<span class="k">$&</span>');
