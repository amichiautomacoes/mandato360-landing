# Backend Mandato360

API de leitura para integrar os indicadores eleitorais de Minas Gerais ao site Mandato360. Os serviços Python reusam os cálculos do painel original e retornam dados tipados para o Next.js montar suas telas.

## Rodar localmente

Requer Python 3.12 e [uv](https://docs.astral.sh/uv/). Copie o exemplo para `.env`, preencha as variáveis e inicie o serviço.

```powershell
Copy-Item .env.example .env
uv sync --locked
uv run --locked uvicorn eleitoral.api.main:app --reload
```

| Variável | Uso |
| --- | --- |
| `HF_BUCKET_URL` | URL do bucket Hugging Face |
| `HF_VISUALIZACAO_PREFIX` | Pasta das candidaturas a deputado estadual, com padrão `dep_estaduais` |
| `HF_VISUALIZACAO_FEDERAL_PREFIX` | Pasta das candidaturas a deputado federal, com padrão `dep_federais` |
| `HF_GEOGRAPHY_PREFIX` | Pasta das malhas de bairros e setores, com padrão `IBGE/malha_mapas` |
| `HF_GEOGRAPHY_REFERENCE_PREFIX` | Pasta das referências intramunicipais IBGE e TSE, com padrão `IBGE/MG/dadosterritorio` |
| `HF_TOKEN` | Credencial de leitura do bucket quando necessário |
| `MANDATO360_API_KEY` | Chave de integração compartilhada entre o backend e o servidor Next.js |

Gere a chave de integração com `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Use a chave no cabeçalho `Authorization: Bearer <chave>` para as rotas em `/api/v1/`.

A documentação interativa fica em `/docs` e o contrato em `/openapi.json`. A rota `/health` indica que o processo responde.

## Rotas

Todas as rotas de dados têm o prefixo `/api/v1`. Nas rotas de candidatura, use `/candidatos/{candidato_id}/{ano}` como base. O `ano` é o da pasta publicada do candidato. O filtro `eleicao` escolhe o período apresentado pelos mapas.

| Recurso | Rota |
| --- | --- |
| Catálogo por cargo com ano de referência | `GET /candidatos?cargo=deputado_estadual` ou `GET /candidatos?cargo=deputado_federal` |
| Perfil e foto | `GET /candidatos/{candidato_id}/{ano}` e `GET /candidatos/{candidato_id}/{ano}/foto` |
| DRE Campanha | `GET /candidatos/{candidato_id}/{ano}/dre` |
| Votação por município ou mesorregião | `GET /candidatos/{candidato_id}/{ano}/territorio` |
| Votação intramunicipal e polígonos | `GET /candidatos/{candidato_id}/{ano}/territorio/{codigo_ibge}` |
| Concentração acumulada dos votos | `GET /candidatos/{candidato_id}/{ano}/concentracao` |
| Eleitor ideal, clusters e distribuição | `GET /candidatos/{candidato_id}/{ano}/dna` |
| Potencial demográfico municipal e setorial | `GET /candidatos/{candidato_id}/{ano}/dna/expansao` e `GET /candidatos/{candidato_id}/{ano}/dna/expansao/{codigo_ibge}` |
| Força política local e atuação parlamentar | `GET /candidatos/{candidato_id}/{ano}/impacto` e `GET /candidatos/{candidato_id}/{ano}/impacto/{codigo_ibge}` |
| Seletores e malhas de Minas Gerais | `GET /geografia/municipios` e `GET /geografia/malhas/{nivel}` |

O catálogo usa `deputado_estadual` por padrão. Envie o `id` que o catálogo devolve nos endpoints da candidatura. IDs federais começam com `deputado_federal:`, o que permite identificar a fonte dos dados quando uma mesma pasta de candidatura aparece nos dois cargos.

O filtro `eleicao` aceita `2018`, `2022`, `2026` ou `projecao-2030`. No mapa estadual, `nivel` é `municipio` ou `mesorregiao`. As malhas estaduais usam `municipios` ou `mesorregioes` e podem ser reaproveitadas entre candidaturas. Use `properties.id` no GeoJSON para relacionar os polígonos aos registros de métricas.

As malhas municipais e mesorregionais de MG e a tabela de correspondência IBGE/TSE são versionadas em [`geography_data/`](src/eleitoral/backend/geography_data/) e instaladas junto com a API na imagem Docker. Os dois arquivos de geometria vêm de `IBGE/malha_mapas` e a tabela de `IBGE/MG/dadosterritorio` no bucket de dados. Para atualizar a referência estadual, versione os novos arquivos e gere outro deploy. As rotas de geografia estadual leem essa cópia da imagem. Os dados das candidaturas e as referências intramunicipais são lidos no Hugging Face.

A distribuição do DNA aceita `mesorregiao` e `municipio` como recortes. A DRE aceita `tipo_doador`, `top10`, `situacao_atribuicao`, `recorte_execucao`, `grupo_execucao`, `comparar_execucao`, `recorte_destino` e `fonte`. `comparar_execucao` seleciona a comparação por categoria ou fornecedor no recorte global. Os identificadores para escolher um grupo de execução vêm de `execucao.grupos`. A API usa identificadores opacos para grupos e omite as colunas de CPF e CNPJ. Uma rotação da chave muda esses identificadores, que devem ser usados na mesma consulta e recorte em que foram carregados.

Valores monetários são strings decimais, como `"100.20"`. Códigos IBGE e TSE são strings. `null` indica valor indisponível, com zero reservado para valor conhecido. Frações ficam entre 0 e 1, enquanto campos percentuais usam a escala de 0 a 100, salvo indicadores que podem superar 100. A API informa disponibilidade por bloco na DRE e separa votos históricos desconhecidos de votos iguais a zero.

Credencial inválida retorna `401`. Identificador ou recorte desconhecido retorna `404` quando o recurso depende de uma identificação explícita. Parâmetros inválidos retornam `422` e falhas de configuração ou da fonte de dados retornam `503`.

## Integração com Next.js

Configure `MANDATO360_API_URL` e `MANDATO360_API_KEY` como variáveis do servidor Next.js. Use o servidor para consultar a API e encaminhe ao navegador somente os dados necessários para a página. Gere os tipos TypeScript a partir de `/openapi.json`. O token do Hugging Face fica no serviço Python.

Comece pelo catálogo de candidatos e pela DRE. Os mapas podem carregar a malha estadual separadamente e solicitar o GeoJSON intramunicipal ao abrir um município.

## Deploy

Para publicar a API junto com a landing e o dashboard, use o [Dockerfile da raiz no EasyPanel](../README.md#publicar-um-contêiner-no-easypanel). Os dois processos usam a mesma chave no mesmo contêiner. O Next.js consulta a API na porta interna `8000`.

Para executar a API isoladamente, o Dockerfile da pasta `api/` prepara um contêiner que escuta na porta `8000` e verifica a rota `/health`.

```powershell
docker build -t backend-mandato360 .
docker run --rm --env-file .env -p 8000:8000 backend-mandato360
```

Para rodar a suíte local, use `uv run --locked python -m unittest discover -s tests -v`. Os testes usam dados sintéticos e rodam sem token nem acesso ao bucket.
