import unittest
from unittest.mock import patch

import pandas as pd
from fastapi.testclient import TestClient

from eleitoral.api.main import app
from eleitoral.backend.hf_repository import CargoDeputado


PREFIX = "/api/v1/candidatos/ana/2026"
ROOT = "dep_estadual/ana/2026/"
KEY = "chave-do-teste-unitario"
PRIVATE_DOCUMENT = "00000000000"
ENV = {
    "HF_BUCKET_URL": "hf://buckets/testes/eleitoral",
    "HF_VISUALIZACAO_PREFIX": "dep_estadual",
    "MANDATO360_API_KEY": KEY,
}


class ApiTests(unittest.TestCase):
    def setUp(self):
        votes = pd.DataFrame([
            {
                "cd_municipio": "00400", "cd_ibge_municipio": "3101631", "nm_municipio": "Cidade A",
                "nm_mesorregiao": "Região A", "sg_partido": "TESTE", "qt_votos": 80,
                "qt_votos_validos_municipio": 200, "pct_market_share": 40,
                "qt_votos_candidato_2022": 60, "qt_votos_validos_2022": 200, "diff_market_share_pp_vs_2022": 10,
            },
            {
                "cd_municipio": "00500", "cd_ibge_municipio": "3106200", "nm_municipio": "Cidade B",
                "nm_mesorregiao": "Região A", "sg_partido": "TESTE", "qt_votos": 0,
                "qt_votos_validos_municipio": 100, "pct_market_share": 0,
                "qt_votos_candidato_2022": None, "qt_votos_validos_2022": None,
            },
        ])
        self.frames = {
            ROOT + "territorio/stage01a_municipios.parquet": votes,
            ROOT + "gastos/stage05a_resumo_financeiro.parquet": pd.DataFrame([{
                "receita_total": "150.20", "receita_financeira": "100.20", "receita_estimavel": "50.00",
                "despesa_contratada": "90.00", "despesa_paga": "70.00",
            }]),
            ROOT + "gastos/stage05b_concentracao_doadores.parquet": pd.DataFrame([{
                "tipo_doador": "imediato", "rank_doador": 1, "nm_doador": "Apoiador",
                "nr_cpf_cnpj_doador": PRIVATE_DOCUMENT, "valor_atribuido": "10.50",
                "pct_receita_total": 7, "cobertura_atribuicao_pct": 90, "situacao_atribuicao": "completa",
            }]),
            ROOT + "gastos/stage05d_execucao_resumo.parquet": pd.DataFrame([
                {"recorte": "global", "grupo_chave": "global", "grupo_descricao": "Total", "total_contratado": 90, "total_pago": 70},
                {"recorte": "fornecedor", "grupo_chave": PRIVATE_DOCUMENT, "grupo_descricao": "Fornecedor A", "total_contratado": 40, "total_pago": 35},
            ]),
            ROOT + "gastos/stage05e_receita_despesa_fontes.parquet": pd.DataFrame([{
                "fonte_chave": "fefc", "fonte_descricao": "FEFC", "receita_total": "50.00", "despesa_paga": "30.00",
            }]),
            ROOT + "gastos/stage05e_destinacao_fontes.parquet": pd.DataFrame([{
                "fonte_chave": "fefc", "fonte_descricao": "FEFC", "recorte": "fornecedor",
                "grupo_descricao": "Fornecedor A", "nr_cpf_cnpj_fornecedor": PRIVATE_DOCUMENT,
                "valor_pago": "30.00", "pct_total_pago": 100,
            }]),
            ROOT + "demografico/stage02_genero.parquet": pd.DataFrame([{
                "cd_municipio": "00400", "nm_municipio": "Cidade A", "qt_votos": 80,
                "pct_genero_feminino": 60, "pct_genero_masculino": 40,
            }]),
            ROOT + "perfil/stage04_icp_geral_geo.parquet": pd.DataFrame([{
                "votos_candidato": 80, "genero_principal": "Feminino", "pct_genero_principal": 60,
                "persona_executiva": "Persona A",
            }]),
            ROOT + "potencial_demografico/stage09b_diagnostico_geral_municipio.parquet": pd.DataFrame([{
                "cd_ibge_municipio_setor": "3101631", "votos_obtidos_2026": 80,
                "populacao_estimada_icp": 50, "populacao_total_referencia": 200, "cobertura_dados_completa": True,
            }]),
            ROOT + "forca_local/stage07a_capital_local_municipios.parquet": pd.DataFrame([{
                "cd_municipio": "00400", "nm_municipio": "Cidade A", "capital_local_0a100": 80,
                "sg_partido_prefeito_2024": "A", "vinculo_prefeito": "mesmo_partido",
            }]),
            ROOT + "forca_local/stage07b_afinidade_eleitos.parquet": pd.DataFrame([{
                "cd_municipio": "00400", "nm_municipio": "Cidade A", "cargo_eleito": "prefeito",
                "nm_eleito": "Pessoa A", "sg_partido_eleito": "A", "vinculo_politico": "mesmo_partido",
                "afinidade_eleito_0a100": 100,
            }]),
            ROOT + "emendas/emendas_legislativa.parquet": pd.DataFrame([{
                "cd_ibge_municipio": "3101631", "valor_pago_atualizado": 50, "valor_indicado": 53,
                "funcao_descricao": "Saúde", "tipo_indicacao": "Individual",
            }]),
        }
        def files_for_office(cargo: CargoDeputado):
            prefix = "dep_federais/" if cargo == CargoDeputado.FEDERAL else "dep_estadual/"
            return [path for path in self.frames if path.startswith(prefix)]

        self.catalog = self.enterContext(patch(
            "eleitoral.backend.hf_repository.data_files", side_effect=files_for_office,
        ))
        self.enterContext(patch("eleitoral.backend.hf_repository.load_env", return_value=ENV))
        self.enterContext(patch("eleitoral.api.common.load_env", return_value=ENV))
        self.enterContext(patch(
            "eleitoral.backend.hf_repository.load_parquet", side_effect=lambda path, token=None: self.frames[path].copy(),
        ))

        polygon = {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]]}
        geo = {
            "features": [
                {"properties": {"id": code}, "geometry": polygon} for code in ("3101631", "3106200")
            ],
            "mesoregions": {
                "type": "FeatureCollection",
                "features": [{"properties": {"id": "Região A"}, "geometry": polygon}],
            },
        }
        tse = votes[["cd_ibge_municipio", "cd_municipio", "nm_municipio"]].rename(columns={
            "cd_ibge_municipio": "codigo_ibge", "cd_municipio": "codigo_tse", "nm_municipio": "nome_municipio",
        })
        tse["municipio_norm"] = ["CIDADE A", "CIDADE B"]
        names = tse[["codigo_ibge", "nome_municipio"]].rename(columns={"nome_municipio": "nome"})
        regions = votes[["cd_ibge_municipio", "nm_mesorregiao"]].rename(columns={
            "cd_ibge_municipio": "codigo_ibge", "nm_mesorregiao": "mesorregiao_nome",
        })
        regions["regiao_imediata_nome"] = ""
        self.enterContext(patch("eleitoral.backend.geography.load_geo_reference", return_value=(geo, tse, names, regions)))
        self.client = self.enterContext(TestClient(app, headers={"Authorization": f"Bearer {KEY}"}))

    def get(self, route, **kwargs):
        result = self.client.get(route, **kwargs)
        self.assertEqual(result.status_code, 200)
        return result.json()

    def test_health_is_available_without_auth_and_business_routes_require_it(self):
        with TestClient(app) as anonymous:
            self.assertEqual(anonymous.get("/health").json(), {"status": "ok"})
            response = anonymous.get("/api/v1/candidatos")
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.headers["www-authenticate"], "Bearer")
        self.catalog.assert_not_called()

    def test_missing_api_key_rejects_access_before_loading_data(self):
        with patch("eleitoral.api.common.load_env", return_value={}):
            self.assertEqual(self.client.get("/api/v1/candidatos").status_code, 503)
        self.catalog.assert_not_called()

    def test_catalog_and_candidate_are_scoped_to_the_requested_year(self):
        self.assertEqual(self.get("/api/v1/candidatos")[0]["id"], "ana")
        candidate = self.get(PREFIX)
        self.assertEqual(candidate["total_votos"], 80)
        self.assertFalse(candidate["foto_disponivel"])
        self.assertEqual(self.client.get(PREFIX + "/foto").status_code, 404)
        self.assertEqual(self.client.get("/api/v1/candidatos/ana/2018").status_code, 404)
        self.assertEqual(self.client.get("/api/v1/candidatos/desconhecido/2026").status_code, 404)
        self.frames["dep_estadual/ana/2024/territorio/stage01a_municipios.parquet"] = pd.DataFrame([{"qt_votos": 24}])
        self.assertEqual(self.get("/api/v1/candidatos/ana/2024")["total_votos"], 24)

    def test_catalog_and_profile_do_not_mix_identical_folders_across_offices(self):
        route = "/api/v1/candidatos"
        self.assertEqual(self.get(route, params={"cargo": "deputado_federal"}), [])
        self.frames["dep_federais/ana/2026/territorio/stage01a_municipios.parquet"] = pd.DataFrame([{"qt_votos": 120}])

        state = self.get(route, params={"cargo": "deputado_estadual"})
        federal = self.get(route, params={"cargo": "deputado_federal"})
        self.assertEqual([candidate["id"] for candidate in state], ["ana"])
        self.assertEqual([candidate["id"] for candidate in federal], ["deputado_federal:ana"])
        self.assertEqual(federal[0]["cargo"], "Deputado Federal")
        self.assertEqual(self.get(PREFIX)["total_votos"], 80)
        self.assertEqual(self.get(route + "/deputado_federal%3Aana/2026")["total_votos"], 120)
        self.assertEqual(self.client.get(route, params={"cargo": "invalido"}).status_code, 422)

    def test_dre_preserves_decimal_and_uses_opaque_supplier_identifiers(self):
        route = PREFIX + "/dre"
        first = self.client.get(route, params={"recorte_execucao": "fornecedor", "recorte_destino": "fornecedor"})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.headers["Cache-Control"], "private, no-store")
        self.assertNotIn(PRIVATE_DOCUMENT, first.text)
        self.assertNotIn("cpf", first.text)
        data = first.json()
        self.assertEqual(data["balanco"]["receita_total"], "150.20")
        self.assertEqual(data["balanco"]["resultado"], "30.20")
        self.assertEqual(data["doadores"]["ranking"][0]["valor_atribuido"], "10.50")
        group = data["execucao"]["grupo_selecionado"]
        self.assertEqual(len(group), 64)
        again = self.get(route, params={"recorte_execucao": "fornecedor", "grupo_execucao": group})
        self.assertEqual(again["execucao"]["total_pago"], "35")
        self.assertEqual(data["recursos"]["destino"][0]["valor_pago"], "30.00")
        global_view = self.get(route, params={"comparar_execucao": "fornecedor"})["execucao"]
        self.assertEqual(global_view["recorte"], "global")
        self.assertEqual(global_view["comparacao_recorte"], "fornecedor")
        self.assertEqual(global_view["comparacao"][0]["grupo"]["id"], group)

    def test_partial_financial_data_is_distinct_from_an_upstream_failure(self):
        del self.frames[ROOT + "gastos/stage05a_resumo_financeiro.parquet"]
        data = self.get(PREFIX + "/dre")
        self.assertFalse(data["disponibilidade"]["balanco"])
        self.assertIsNone(data["balanco"]["receita_total"])
        self.catalog.side_effect = RuntimeError("internal private storage details")
        result = self.client.get(PREFIX + "/dre")
        self.assertEqual(result.status_code, 503)
        self.assertNotIn("internal private", result.text)

    def test_territory_and_geography_match_codes_and_preserve_missing_history(self):
        current = self.get(PREFIX + "/territorio")
        self.assertEqual(current["unidades"][1]["votos"], 0)
        history = self.get(PREFIX + "/territorio", params={"eleicao": "2022"})
        self.assertEqual(history["unidades"][0]["diferenca_pp"], 10)
        self.assertIsNone(history["unidades"][1]["votos"])
        regions = self.get("/api/v1/geografia/malhas/mesorregioes")
        vote_regions = self.get(PREFIX + "/territorio", params={"nivel": "mesorregiao"})
        self.assertEqual(regions["features"][0]["properties"]["id"], vote_regions["unidades"][0]["id"])
        self.assertEqual(self.get("/api/v1/geografia/municipios")[0]["codigo_tse"], "00400")
        self.assertEqual(self.get(PREFIX + "/concentracao")["municipios"][0]["fracao_acumulada"], 1)

    def test_bairro_indicators_include_votes_without_polygon_link(self):
        self.frames[ROOT + "territorio/stage01b_bairros.parquet"] = pd.DataFrame([
            {"cd_ibge_municipio": "3101631", "cd_bairro": "a", "nm_bairro": "Bairro A", "qt_votos": 50},
            {"cd_ibge_municipio": "3101631", "cd_bairro": "b", "nm_bairro": "Bairro B", "qt_votos": 30},
            {"cd_ibge_municipio": "3106200", "cd_bairro": "c", "nm_bairro": "Bairro C", "qt_votos": 20},
        ])
        with patch("eleitoral.api.territory._mesh", return_value=("setor", pd.DataFrame(), {"features": []}, None)):
            result = self.get(PREFIX + "/territorio/3101631")
        self.assertFalse(result["disponivel"])
        self.assertEqual(result["resumo_bairros"]["total_municipio"], 80)
        self.assertEqual(result["resumo_bairros"]["fracao_votacao_candidato"], 0.8)
        self.assertEqual(result["resumo_bairros"]["bairro_lider"], "Bairro A")
        self.assertEqual(result["resumo_bairros"]["bairros_com_votos"], 2)
        self.assertEqual([row["votos"] for row in result["ranking_bairros"]], [50, 30])

    def test_dna_and_political_impact_return_data_models(self):
        dna = self.get(PREFIX + "/dna", params={"municipio": "3101631"})
        self.assertEqual(dna["persona"], "Persona A")
        self.assertEqual(dna["distribuicao"]["genero"][0]["percentual"], 60)
        region = self.get(PREFIX + "/dna", params={"mesorregiao": "Região A"})
        self.assertEqual(region["votos_no_recorte"], 80)
        self.assertEqual(region["distribuicao"]["genero"][0]["percentual"], 60)
        empty_region = self.get(PREFIX + "/dna", params={"mesorregiao": "Região sem dados"})
        self.assertIsNone(empty_region["votos_no_recorte"])
        self.assertEqual(empty_region["distribuicao"]["genero"], [])
        expansion = self.get(PREFIX + "/dna/expansao")
        self.assertEqual(expansion["metodologia"], "stage09b")
        self.assertEqual(expansion["municipios"][1]["classe"], "CINZA")
        self.assertFalse(expansion["municipios"][1]["tem_diagnostico"])
        city = self.get(PREFIX + "/impacto/3101631")
        self.assertEqual(city["forca_local"]["eleitos"][0]["nome"], "Pessoa A")
        self.assertEqual(city["emendas"][0]["valor_indicado"], "53")
        state = self.get(PREFIX + "/impacto")
        self.assertEqual(state["forca_local"][0]["classe"], "Máquina eficiente")
        self.assertEqual(state["resumo_emendas"]["votos_maior_beneficiado"], 80)

    def test_openapi_documents_bearer_and_decimal_responses(self):
        schema = self.get("/openapi.json")
        self.assertEqual(schema["components"]["securitySchemes"]["Mandato360Bearer"]["scheme"], "bearer")
        self.assertIn({"Mandato360Bearer": []}, schema["paths"]["/api/v1/candidatos"]["get"]["security"])
        self.assertIn({"type": "string"}, [
            {k: v for k, v in option.items() if k == "type"}
            for option in schema["components"]["schemas"]["Balanco"]["properties"]["receita_total"]["anyOf"]
        ])


if __name__ == "__main__":
    unittest.main()
