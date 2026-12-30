import type { APIRoute } from "astro";
import { ogSpecs, renderOg } from "../../lib/og";

export async function getStaticPaths() {
  return Object.entries(await ogSpecs()).map(([name, spec]) => ({ params: { name }, props: { spec } }));
}

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await renderOg(props.spec)), { headers: { "Content-Type": "image/png" } });
