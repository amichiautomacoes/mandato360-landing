// Synthetic data for interaction checks. No external services or credentials.
import http from "node:http";

const candidate = { id: "validacao", nome: "Candidatura de validação", cargo: "Deputado estadual", ano_referencia: 2026 };
const towns = [
  { id: "3106200", nome: "Belo Horizonte" }, { id: "3170206", nome: "Uberlândia" },
  { id: "3136702", nome: "Juiz de Fora" }, { id: "3143302", nome: "Montes Claros" },
  { id: "3118601", nome: "Contagem" }, { id: "3127701", nome: "Governador Valadares" },
];
const strengths = ["Máquina eficiente", "Traição ou máquina inoperante", "Voto orgânico / opinião", "Sem penetração"];
const amendments = ["Reduto Atendido", "Investimento", "Reduto Desassistido", "Sem Expressão", "Votos sem emendas", "Sem votos nem emendas"];
const geo = { features: towns.map((town, i) => {
  const x = -46 + i % 3, y = -20 + Math.floor(i / 3);
  return { properties: town, geometry: { type: "Polygon", coordinates: [[[x, y], [x + 0.9, y], [x + 0.9, y + 0.9], [x, y + 0.9], [x, y]]] } };
}) };
const groups = (classes) => classes.map((classe, i) => ({ classe, municipios: i === 3 ? 0 : 100 + i, fracao_dos_votos: i === 3 ? 0 : 0.12, municipio_lider: towns[i]?.nome, votos: 4200, votos_no_lider: 1200 }));
const impact = {
  referencia_estadual_pct: 4.2,
  forca_local: towns.map((town, i) => ({ codigo_ibge: town.id, municipio: town.nome, votos: 4200, capital_local: 62, participacao_pct: 7, classe: strengths[i % 4] })),
  classes_forca_local: groups(strengths), categorias_emendas: groups(amendments),
  atuacao_parlamentar: towns.map((town, i) => ({ codigo_ibge: town.id, municipio: town.nome, votos: 4200, valor_emendas: "1500000.00", reais_por_voto: "357.14", categoria: amendments[i] })),
  resumo_emendas: { reciprocidade: 0.42, maior_beneficiado: "Belo Horizonte", valor_maior_beneficiado: "1500000.00", media_reais_por_voto: "357.14", votos_maior_beneficiado: 4200 },
};
http.createServer((req, res) => {
  const parts = new URL(req.url, "http://127.0.0.1").pathname.split("/").filter(Boolean);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const send = (data) => res.end(JSON.stringify(data));
  if (parts[2] === "geografia") return send(parts[3] === "municipios" ? towns : geo);
  if (parts.length === 3) return send([candidate, { ...candidate, id: "ausente", nome: "Candidatura sem dados" }]);
  if (parts[5] !== "impacto") return send({ ...candidate, partido: "Validação", total_votos: 25200, foto_disponivel: false });
  if (parts[3] === "ausente") return send({ forca_local: [], atuacao_parlamentar: [], classes_forca_local: [], categorias_emendas: [], resumo_emendas: null, referencia_estadual_pct: null });
  if (!parts[6]) return send(impact);
  const town = towns.find(({ id }) => id === parts[6]) ?? towns[0];
  return send({ municipio: town, forca_local: {
    votos: 4200, capital_local: 62, participacao_pct: 7, vereadores: 20, vereadores_aliados: 12,
    partido_prefeito: "Validação", vinculo_prefeito: "Aliado", ano_base_eleitos: 2024,
    eleitos: [{ nome: "Representante de validação", cargo: "Prefeito", partido: "Validação", vinculo: "Aliado", afinidade: 80 }],
  }, atuacao_parlamentar: impact.atuacao_parlamentar.find(({ codigo_ibge }) => codigo_ibge === town.id),
  emendas: [{ finalidade: "Saúde", tipo_indicacao: "Individual", indicacoes: 2, valor_indicado: "1500000.00" }] });
}).listen(3204, "127.0.0.1");
