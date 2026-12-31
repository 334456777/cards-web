import type { APIRoute } from "astro";
import original from "../../txt/扑克牌占卜.txt?raw";

/** 原文 /original.txt:构建时照原样输出 txt/扑克牌占卜.txt。开头加 UTF-8 标记(BOM):线上的响应头不带编码,缺了中文会乱码。 */
export const GET: APIRoute = () => new Response("\uFEFF" + original, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
