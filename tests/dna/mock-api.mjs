// Synthetic fixtures, used only by the local browser suite.
import http from "node:http";

const candidates = ["padrao", "ausente", "zero"].map((id) => ({ id, nome: `Validação DNA ${id}`, cargo: "Deputado estadual", ano_referencia: 2026 }));
const towns = [{ id: "3106200", nome: "Belo Horizonte", mesorregiao: "Metropolitana" }];
const geometry = { type: "Polygon", coordinates: [[[-44, -20], [-43.8, -20], [-43.8, -19.8], [-44, -19.8], [-44, -20]]] };
const geo = { features: [{ properties: { id: "3106200", nome: "Belo Horizonte" }, geometry }] };
const distributions = {
  genero: [["Feminino", 58], ["Masculino", 42]],
  idade: [["35 a 44 anos", 36], ["45 a 59 anos", 28], ["25 a 34 anos", 22], ["60 anos ou mais", 10], ["18 a 24 anos", 3], ["Outros", 1]],
  escolaridade: [["Ensino médio completo", 64], ["Ensino superior completo", 36]],
  estado_civil: [["Casado", 54], ["Solteiro", 46]],
};
function dna(candidate, query) {
  const absent = candidate === "ausente";
  const zero = candidate === "zero";
  const distribuicao = Object.fromEntries(Object.entries(distributions).map(([dimensao, items]) => [dimensao,
    absent ? [] : items.map(([categoria, percentual]) => ({ dimensao, categoria, percentual: zero ? 0 : percentual }))]));
  return {
    municipio: query.has("municipio") ? towns[0] : null, votos_no_recorte: absent ? null : zero ? 0 : query.has("municipio") ? 12345 : 42000,
    persona: absent ? null : "Mulheres; 35 a 44 anos; Ensino médio completo", resumo_perfil: "Perfil estimado da base eleitoral para validação de interface.",
    eleitor_ideal: absent ? [{ dimensao: "genero", categoria: "Indisponível", percentual: null }] : Object.values(distribuicao).map((items) => items[0]),
    distribuicao,
    clusters: absent ? [] : [{ id: "principal", classificacao: "Base principal", persona: "Mulheres de 35 a 44 anos", motivo: "Perfil de maior participação na base estimada.", votos: zero ? 0 : 24000, percentual: zero ? 0 : 57.14, demografia: Object.values(distribuicao).map((items) => items[0]) }],
  };
}
http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const send = (data) => res.end(JSON.stringify(data));
  if (url.pathname === "/api/v1/candidatos") return send(candidates);
  if (url.pathname === "/api/v1/geografia/municipios") return send(towns);
  if (url.pathname === "/api/v1/geografia/malhas/municipios") return send(geo);
  const parts = url.pathname.split("/").filter(Boolean);
  const candidate = candidates.find(({ id }) => id === parts[3]);
  if (!candidate) { res.statusCode = 404; return send({ detail: "Not found" }); }
  if (parts[5] !== "dna") return send({ ...candidate, partido: "Validação", total_votos: 42000, foto_disponivel: false });
  if (parts[6] !== "expansao") return send(dna(candidate.id, url.searchParams));
  const units = [{ id: "3106200", nome: "Belo Horizonte", votos: 12345, classe: "VERDE", oportunidade_demografica: 25000, similaridade: 58 }];
  if (parts[7]) return send({ municipio: towns[0], perfis_disponiveis: ["ELEITOR IDEAL"], disponivel: true, geojson: geo, contorno: geometry, setores: units, bairros_por_classe: { AZUL: 0, VERDE: 1, AMARELO: 0, CINZA: 0 } });
  return send({ perfil: "ELEITOR IDEAL", perfis_disponiveis: ["ELEITOR IDEAL"], municipios: units, metodologia: "stage09b" });
}).listen(3194, "127.0.0.1");
