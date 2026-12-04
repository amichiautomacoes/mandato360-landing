import { candidateEndpoint, dashboardRequest } from "@/lib/dashboard-api";

export async function GET(_request: Request, context: RouteContext<"/dashboard/foto/[candidato]/[ano]">) {
  const { candidato, ano } = await context.params;
  if (!/^\d{4}$/.test(ano) || !candidato || candidato.length > 180 || candidato.includes("/") || candidato.includes("\\") || candidato === "." || candidato === "..") {
    return new Response(null, { status: 404 });
  }

  const photo = await dashboardRequest(`${candidateEndpoint(candidato, ano)}/foto`);
  const mime = photo?.headers.get("content-type");
  if (!photo?.ok || !mime || !["image/png", "image/jpeg", "image/webp"].includes(mime)) {
    return new Response(null, { status: 404 });
  }

  return new Response(photo.body, { headers: { "Content-Type": mime, "Cache-Control": "private, max-age=300" } });
}
