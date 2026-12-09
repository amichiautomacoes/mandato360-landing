# MANDATO 360

Landing e dashboard em Next.js 16.4.6, React 19.3.1 e TypeScript. A API FastAPI que fornece os dados eleitorais fica em [`api/`](api/README.md).

## Desenvolvimento

Requisitos: Node.js 22.14 ou superior na linha 22 e npm.

```powershell
npm.cmd ci
npm.cmd run dev
```

Abra <http://localhost:3000>. No PowerShell, use `npm.cmd` se a execução de scripts `.ps1` estiver restrita.

Para rodar o frontend diretamente com npm, inicie também a [API local](api/README.md#rodar-localmente). No `.env.local` da landing, configure `MANDATO360_API_URL=http://127.0.0.1:8000` e use a mesma `MANDATO360_API_KEY` da API. As duas variáveis são lidas pelo servidor Next.js em tempo de execução.

## Verificação e versão de produção

```powershell
npm.cmd run check
npm.cmd run build
npm.cmd start
```

`check` executa ESLint sem avisos, gera os tipos das rotas, verifica TypeScript estrito e recompila/executa os 23 testes de interações e preservação das geometrias. Os testes unitários simulam APIs nativas; a avaliação visual e de interações em navegador é uma verificação separada.

`build` gera `.next/standalone/` com o servidor e as dependências necessárias, e inclui imagens, fontes, vídeos, CSS e JavaScript no mesmo pacote. `start` executa esse servidor na porta 3000. As variáveis `PORT` e `HOSTNAME` permitem alterar o endereço de escuta. O container preserva a porta da implantação existente e usa `0.0.0.0:8501` por padrão.

Validação em 18/11/2026: instalação limpa, lint, TypeScript, 21 testes unitários, 34 testes no navegador e build aprovados. O conteúdo, as 153 mídias e os arquivos Taste foram conferidos por SHA-256. Registros em [`docs/deployment-validation.json`](docs/deployment-validation.json) e [`docs/browser-validation.md`](docs/browser-validation.md). A auditoria Taste ainda aponta o peso dos vídeos HQ e uma sobreposição pontual do contato flutuante no celular. A construção da imagem e a conferência do domínio ficam para a publicação no EasyPanel.

Para repetir os testes de navegador, com Google Chrome instalado:

```powershell
npm.cmd run build
npm.cmd run test:browser
```

O Playwright inicia o servidor de produção em loopback na porta 3173. Os testes
usam Chrome headless e incluem emulação de toque; as instruções para Chromium e
o relatório de evidências estão no documento de validação.

Para validar especificamente a DRE Campanha após o build, execute `npm.cmd run test:dre`.
Essa suíte usa uma API sintética local na porta 3184 e o frontend na porta 3183,
sem credenciais reais ou acesso ao Hugging Face. Verifica os sete gráficos em
1440, 1024, 768 e 390 pixels, tooltips, filtros, tabelas, teclado, valores ausentes,
valores zerados e comprometimento acima de 100%.

## Repositório e GitHub

A verificação automática está em [`.github/workflows/validate.yml`](.github/workflows/validate.yml). Ela confere a configuração do Compose, verifica lint e tipos, compila a aplicação e executa os testes de navegador e das duas aplicações. Também pode ser iniciada manualmente em **Actions**. A publicação continua no EasyPanel.

O fluxo usa Node.js conforme `.nvmrc` e Google Chrome para os vídeos MP4, seguindo a [documentação de navegadores do Playwright](https://playwright.dev/docs/browsers). Os relatórios de navegador ficam disponíveis nos resultados da execução por sete dias.

Inclua no repositório o código Next.js, `public/`, testes, configurações, `package-lock.json`, `.env.example`, documentação e as ferramentas em `.agents/skills/`. As regras em `.gitattributes` mantêm texto com finais de linha compatíveis com Linux e preservam os bytes das ferramentas importadas e mídias.

O `.gitignore` mantém credenciais e configurações `.env*` fora do Git, com exceção do exemplo sem valores privados. Dependências instaladas, compilações, caches e relatórios temporários também são ignorados. A cópia de referência de outro projeto em `docs/taste/reference-project/` permanece disponível localmente e não será enviada ao GitHub; o pacote Taste em `.agents/skills/design-taste-frontend/`, a descrição e o manifesto de importação serão versionados.

Nenhum segredo pessoal é necessário para essa verificação automática. Os testes de navegador rodam com a integração externa desabilitada.

Auditoria de dependências em 18/11/2026: `npm audit --omit=dev` encontrou **zero vulnerabilidades nas dependências de produção**. A auditoria completa registrou 14 pacotes afetados na cadeia das ferramentas de desenvolvimento por um único [aviso do picomatch, sem versão corrigida informada](https://github.com/advisories/GHSA-fc5q-39xc-vjpf). Esse ponto fica registrado para manutenção; as versões do Next.js e das ferramentas foram mantidas.

## Publicação conjunta no EasyPanel

O [`compose.yaml`](compose.yaml) constrói duas imagens. O Next.js consulta `http://backend:8000` pela rede interna, e o domínio público aponta para a landing.

1. Crie um serviço **Compose** ligado ao repositório `amichiautomacoes/mandato360-landing`. Selecione a branch da versão, **Build Path** `/` e **Docker Compose File** `compose.yaml`.
2. Em **Environment**, habilite **Create .env file** e configure `MANDATO360_API_KEY` e `HF_BUCKET_URL`. Para um bucket privado, informe `HF_TOKEN`. Os demais valores e seus padrões estão em [`.env.example`](.env.example).
3. Publique o serviço. Para validar a migração, aponte um domínio temporário ao contêiner **landing**, protocolo **HTTP**, porta **8501**. A API é acessada internamente pelo nome `backend`.
4. Confira `GET /api/health` e abra `/dashboard` para validar a lista de candidatos antes de direcionar o domínio principal ao novo serviço.

O Compose repassa a mesma chave de integração aos dois contêineres. As variáveis do Hugging Face são usadas pelo Python. O EasyPanel constrói as duas imagens e fornece o acesso externo à landing.

[Documentação do serviço Compose no EasyPanel](https://easypanel.io/docs/services/compose)

## Publicação da landing em um serviço App

A imagem Docker será construída no EasyPanel. A preparação local usa apenas Node.js; não é necessário abrir Docker nesta máquina.

1. Crie ou atualize o serviço **App** ligado ao repositório `amichiautomacoes/mandato360-landing`, branch `main`.
2. Selecione **Build Path** `/` e o builder **Dockerfile**, arquivo `Dockerfile`.
3. Configure `MANDATO360_API_URL` com o endereço HTTP/HTTPS do backend acessível pelo serviço Next.js. Configure `MANDATO360_API_KEY` com a chave de integração já definida no serviço Python.
4. No domínio, use protocolo interno **HTTP** e porta de destino **8501**. Se o serviço definir `PORT`, use esse mesmo valor no domínio. O certificado HTTPS e o roteamento externo ficam a cargo do EasyPanel.
5. Publique a versão atualizada. O build executa `npm ci`, as verificações de qualidade e a compilação de produção; uma falha interrompe a construção.
6. Confira os logs e `GET /api/health`, que deve responder HTTP 200 com `{"status":"ok"}`. Abra `/dashboard`, troque de candidato e confira os indicadores no domínio publicado.

O Dockerfile usa Node.js 22, instalação pelo `package-lock.json`, etapas separadas de instalação/compilação/execução e usuário sem privilégios de root. A imagem final recebe somente o pacote standalone. O healthcheck consulta `/api/health` a cada 30 segundos. Logs seguem para a saída do container.

O contexto do build inclui apenas código, testes, configurações e mídias necessários. Arquivos `.env`, credenciais, histórico Git, skills, documentação, `node_modules` local e arquivos gerados ficam fora da imagem.

A landing e o dashboard são sem estado e funcionam sem banco ou volume persistente. O servidor Next.js envia a credencial ao backend no cabeçalho `Authorization: Bearer`. A rota `/dashboard` informa quando o catálogo está indisponível.

Referências: [build no EasyPanel](https://easypanel.io/docs/builders), [domínios e variáveis do serviço App](https://easypanel.io/docs/services/app) e [pacote standalone do Next.js](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).

## Dashboard eleitoral

O dashboard integrado em `/dashboard` tem quatro módulos. RaioX Territorial inclui os mapas estadual e de bairros com eleições independentes e concentração dos votos. DNA do Eleitor reúne perfil, distribuição e expansão demográfica. DRE Campanha mostra a receita, a execução e o caminho dos recursos. Impacto político reúne força local e atuação parlamentar. A candidatura e os filtros são preservados na URL. Os mapas usam as geometrias retornadas pela API.

O dashboard consome a API em [`api/`](api/README.md), importada do [backend-mandato360](https://github.com/amichiautomacoes/backend-mandato360). A API usa a porta interna 8000. Em execução local, `/openapi.json` fornece o contrato das rotas.

No RaioX Territorial, os mapas usam MapLibre GL JS com react-map-gl, e as roscas, a curva acumulada e as barras de detalhamento usam Recharts. A camada visual mantém as geometrias fornecidas pela API, incluindo coordenadas, ilhas, recortes internos e contornos municipais, com simplificação desativada na fonte GeoJSON. Não há serviço externo de mapa-base. Em ambientes sem WebGL, os mapas usam a renderização Canvas existente. A curva mantém os segmentos lineares e o eixo horizontal logarítmico. DNA do Eleitor e Impacto político mantêm seus componentes visuais anteriores.

A DRE Campanha usa Recharts nas duas roscas, no medidor semicircular e nas barras
de etapas, doadores, execução e fontes. Os indicadores financeiros ficam visíveis
sem expansão. A apresentação preserva os filtros, percentuais e valores da API,
incluindo valores desconhecidos e comprometimento superior a 100%.

## Conteúdo e mídias

Impacto Político usa o mesmo motor MapLibre do RaioX nos dois mapas municipais,
com alternativa Canvas quando WebGL não está disponível. A busca de municípios
aceita nomes sem acentos e seleção pelo teclado. Os estilos são específicos do
módulo em `src/app/dashboard/impact.module.css`. Após o build, execute
`npm.cmd run test:impact` para verificar mapas, filtros, detalhes, busca e estados
sem dados em 1440, 1024, 768 e 390 pixels. A suíte usa dados e polígonos sintéticos
locais, sem acesso ao Hugging Face.

A landing e o dashboard usam os [tokens da identidade visual 2.1](design_system_mandato360/tokens.css) e a fonte Inter servida pelo próprio site. As regras de cor para gráficos e mapas estão no [guia de identidade](design_system_mandato360/DESIGN.md#visualização-de-dados).

Edite os textos e configurações em `src/data/content.json`. As imagens, os vídeos e as fontes ficam em `public/`; os caminhos do JSON são relativos a essa pasta. O conteúdo é importado durante a compilação: alterações exigem novo build e nova publicação.

## Organização

| Caminho | Responsabilidade |
| --- | --- |
| `src/app/` | Home, dashboard, página 404, layout, CSS e healthcheck |
| `src/components/` | Seções, galerias, lightbox e componentes reutilizáveis |
| `src/hooks/` | Integração React com APIs nativas |
| `src/lib/` | Conteúdo, mídias e controladores de interação |
| `src/types/` | Contratos TypeScript |
| `src/styles/` | Fontes locais |
| `src/data/content.json` | Fonte única do conteúdo |
| `public/` | 153 arquivos de mídia e licença da fonte |
| `tests/` | Testes das interações |
| `api/` | API FastAPI, cálculos eleitorais em Python, testes e Dockerfile |
| `compose.yaml` | Publicação conjunta da landing e da API |
| `scripts/prepare-standalone.mjs` | Inclusão de mídias e arquivos estáticos no pacote de produção |
| `Dockerfile` | Imagem de produção para o EasyPanel |
| `.agents/skills/` | Ferramentas de apoio ao desenvolvimento |
| `.github/workflows/validate.yml` | Verificação automática no GitHub |
| `docs/taste/` | Descrição e manifesto da cópia Taste; `reference-project/` é um arquivo de referência somente local |

A limpeza removeu a aplicação Flask, templates e scripts antigos, mídias duplicadas, ambiente Python, caches antigos e registros da migração. O conteúdo e as mídias da landing Next.js foram preservados.
