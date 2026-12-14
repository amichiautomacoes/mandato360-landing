// Synthetic data for local browser verification. Never used by the application runtime.
import http from "node:http";

const candidates = [
  { id: "padrao", nome: "Candidatura de validação", cargo: "Deputado estadual", ano_referencia: 2026 },
  { id: "excesso", nome: "Orçamento acima de 100%", cargo: "Deputado estadual", ano_referencia: 2026 },
  { id: "zero", nome: "Receitas iguais a zero", cargo: "Deputado estadual", ano_referencia: 2026 },
  { id: "ausente", nome: "Dados indisponíveis", cargo: "Deputado estadual", ano_referencia: 2026 },
  { id: "deputado_federal:padrao", nome: "Candidatura federal de validação", cargo: "Deputado federal", ano_referencia: 2026 },
  { id: "deputado_federal:outra", nome: "Outra candidatura federal", cargo: "Deputado federal", ano_referencia: 2026 },
];

function dre(candidate, query) {
  const zero = candidate === "zero";
  const total = zero ? "0.00" : "1250000.00";
  const paid = zero ? "0.00" : "860000.00";
  const contracted = zero ? "0.00" : candidate === "excesso" ? "1750000.00" : "1100000.00";
  const origin = query.get("tipo_doador") === "originario";
  const top10 = query.get("top10") !== "false";
  return {
    disponibilidade: { balanco: candidate !== "ausente", doadores: candidate !== "ausente", execucao: candidate !== "ausente", destino: candidate !== "ausente" },
    balanco: {
      receita_total: total, receita_financeira: zero ? "0.00" : "1000000.00", receita_estimavel: zero ? "0.00" : "250000.00",
      despesa_contratada: contracted, despesa_paga: paid, resultado: zero ? "0.00" : "140000.00",
      saldo_a_pagar: zero ? "0.00" : candidate === "excesso" ? "890000.00" : "240000.00",
      comprometimento_pct: zero ? null : candidate === "excesso" ? 140 : 88,
      composicao_receita_pct: zero ? null : { financeira: "80", estimavel: "20" }, funil_disponivel: !zero,
    },
    doadores: {
      tipo: origin ? "originario" : "imediato", top10,
      situacoes_disponiveis: ["identificado", "pendente"], situacoes_no_recorte: ["identificado"],
      maior_doador: "Doador de validação 1", valor_maior_doador: zero ? "0.00" : "300000.00",
      concentracao_top10_pct: zero ? null : 72, cobertura_pct: zero ? null : 92,
      total_no_recorte: zero ? 0 : top10 ? 10 : 24, vinculos_pendentes: zero ? 0 : 2,
      ranking: zero ? [] : Array.from({ length: top10 ? 10 : 24 }, (_, i) => ({
        rank: i + 1, nome: `${origin ? "Origem identificada" : "Doador de validação"} ${i + 1}${i === 1 ? " — Organização com nome extenso para verificar a leitura no celular" : ""}`,
        valor_atribuido: String(300000 / (i + 1)), pct_receita_total: 24 / (i + 1), qt_receitas_vinculadas: i + 1,
      })),
    },
    execucao: {
      recorte: query.get("recorte_execucao") || "global", grupos: query.get("recorte_execucao") === "global" ? [] : [{ id: "a".repeat(64), nome: "Publicidade" }],
      grupo_selecionado: query.get("grupo_execucao") || null,
      total_contratado: contracted, total_pago: paid, taxa_execucao_pct: zero ? null : 78.18,
      saldo_em_aberto: zero ? "0.00" : "240000.00", defasagem_media_conhecida_dias: null,
      saldo_liquido: null, excesso_pago_conhecido: "0.00", contratado_sem_pagamento: "0.00",
      comparacao: zero ? [] : [
        { grupo: { id: "publicidade", nome: "Publicidade e comunicação" }, total_contratado: "600000.00", total_pago: "420000.00" },
        { grupo: { id: "estrutura", nome: "Estrutura e serviços de campanha" }, total_contratado: "500000.00", total_pago: "440000.00" },
        { grupo: { id: "zero", nome: "Contrato sem pagamento" }, total_contratado: "1500.00", total_pago: "0.00" },
        { grupo: { id: "desconhecido", nome: "Pagamento desconhecido" }, total_contratado: "1000.00", total_pago: null },
      ], comparacao_omitidos: 0, comparacao_recorte: query.get("comparar_execucao") || "categoria",
    },
    recursos: {
      fontes_disponiveis: [{ id: "fundo", nome: "Fundo eleitoral" }, { id: "proprios", nome: "Recursos próprios" }],
      fontes: zero ? [] : [
        { id: "fundo", nome: "Fundo eleitoral", receita_total: "1000000.00", receita_financeira: "1000000.00", despesa_paga: "750000.00", saldo_financeiro_observado: "250000.00", taxa_utilizacao_financeira_pct: 75 },
        { id: "proprios", nome: "Recursos próprios", receita_total: "250000.00", receita_financeira: "0.00", despesa_paga: "110000.00", saldo_financeiro_observado: "-110000.00", taxa_utilizacao_financeira_pct: null },
      ], fontes_omitidas: 0,
      destino: zero ? [] : [
        { fonte: "fundo", descricao: query.get("recorte_destino") === "fornecedor" ? "Fornecedor de validação" : "Publicidade e comunicação", valor_pago: "420000.00", pct_total_pago: 48.84 },
        { fonte: "fundo", descricao: "Estrutura e serviços", valor_pago: "440000.00", pct_total_pago: 51.16 },
      ],
    },
  };
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  const parts = url.pathname.split("/").filter(Boolean);
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  if (url.pathname === "/api/v1/candidatos") {
    const federal = url.searchParams.get("cargo") === "deputado_federal";
    return response.end(JSON.stringify(candidates.filter(({ id }) => id.startsWith("deputado_federal:") === federal)));
  }
  const candidate = candidates.find((item) => item.id === decodeURIComponent(parts[3] ?? ""));
  if (candidate && parts[5] === "dre") return response.end(JSON.stringify(dre(candidate.id, url.searchParams)));
  if (candidate) return response.end(JSON.stringify({ ...candidate, partido: "Validação", total_votos: 42000, foto_disponivel: false }));
  response.statusCode = 404;
  response.end(JSON.stringify({ detail: "Not found" }));
});
server.listen(3184, "127.0.0.1");
