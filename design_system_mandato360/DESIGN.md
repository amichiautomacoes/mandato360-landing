# MANDATO 360 — Identidade visual 2.1

Atualizada em 13/11/2026. Fonte oficial da identidade visual do MANDATO 360: cores, logotipos, referência tipográfica e linguagem de acabamento.

## Escopo

Este sistema define a aparência da marca. A montagem dos carrosséis pertence ao procedimento de [arte](../../../skill/carrosel/arte.md) e à [direção visual](../../../conteudo/mandato_360/referencias_mandato360/direcao_visual.md). Quantidade e ordem de slides, narrativa, layouts, distribuição de elementos, dimensões, margens e regras de produção ficam nesses documentos.

## Cores da marca

| Cor | Hex | Uso na identidade |
| --- | --- | --- |
| Azul-marinho profundo | `#01122A` | Fundo principal da marca. |
| Branco | `#FFFFFF` | Texto principal e versão branca da assinatura. |
| Dourado editorial | `#EFBD5C` | Ênfases em títulos, palavras-chave e detalhes editoriais. |
| Ciano de informação | `#42C8F5` | Dados, gráficos, mapas e referências à inteligência de dados. |
| Azul de superfície | `#0B2340` | Variação escura de suporte. |
| Azul de superfície secundária | `#13365B` | Variação de suporte e profundidade. |
| Azul-claro de apoio | `#B6C6DA` | Texto de apoio. |
| Azul-claro secundário | `#90A8C2` | Informação secundária, preservando contraste. |

Marinho, branco, dourado e ciano formam a identidade principal. O dourado enfatiza a mensagem; o ciano identifica informação. Preservar essa distinção e o contraste com o fundo.

As variações de dourado, ciano, transparências e cores semânticas estão em [tokens.css](tokens.css). Verde, âmbar e vermelho são reservados a estados com significado, quando necessários; não substituem as cores principais como decoração.

## Logotipos oficiais

| Arquivo original | Aplicação |
| --- | --- |
| [Logo Branca.png](<Logo Branca.png>) | Assinatura branca para fundos escuros, preferencial no fundo marinho. |
| [Logoland.png](Logoland.png) | Assinatura colorida original, para fundos claros ou áreas em que seus trechos marinho tenham contraste. |

Usar os arquivos originais como referência oficial. Preservar símbolo, nome, desenho, cores, tipografia própria e proporções. Não reconstruir a assinatura com texto digitado, redesenhar o símbolo, recolorir, distorcer ou cortar a marca. A Inter não substitui a tipografia do logotipo.

Manter espaço livre ao redor da assinatura, no mínimo equivalente a um quarto da altura visível da marca. Essa proteção é uma regra de integridade da logo; sua posição e escala na peça são decisões de composição.

As transparências dos PNGs fazem parte dos originais e devem ser preservadas. Os arquivos permanecem sem alterações.

## Referência tipográfica

Inter é a referência tipográfica de implementação do projeto, com alternativas `system-ui`, `Segoe UI` e `sans-serif`. A família usada nas publicações originais não foi confirmada.

O caráter é sem serifa, direto e analítico, com pesos fortes nas ênfases e regulares no texto de apoio. Tamanhos, quebras de linha, entrelinhas e hierarquia espacial são definidos na composição de cada peça.

A fonte variável Inter 4.1 está em [`public/fonts/`](../public/fonts/), com a licença SIL Open Font License 1.1. A documentação e o site usam o mesmo arquivo WOFF2.

## Linguagem de acabamento

- Base escura e contraste claro, com presença institucional e tecnológica.
- Luz fria ciano e detalhes quentes dourados, usados com discrição.
- Variações tonais, sombras e transparências podem dar profundidade sem comprometer a leitura.
- Bordas e traços de caráter fino; texturas discretas e secundárias.
- Efeitos preservam as cores oficiais da logo e o significado das cores nos dados.

## Visualização de dados

Incluída em 01/12/2026. Define as cores e o acabamento de gráficos, redes, mapas de calor e diagramas de fluxo. Os componentes animados que aplicam estas regras ficam em [`producao_reels/assets/visualizacao_dados/`](../../../../producao_reels/assets/visualizacao_dados/README.md).

Cada cor de dado tem uma função. Não a use como decoração.

| Função | Tokens | Regra |
| --- | --- | --- |
| Série única | `--m360-data` (`#42C8F5`) | Uma grandeza só usa o ciano oficial. O título nomeia a série, sem legenda. |
| Destaque | `--m360-viz-highlight` (dourado editorial) e `--m360-viz-context` (`#3A5573`) | O item que a narração cita fica dourado. Os demais ficam em tom neutro. |
| Identidade (categorias) | `--m360-viz-cat-1` a `--m360-viz-cat-4`: `#37ACD9`, `#AC4E87`, `#C99414`, `#876CCA` | Ordem fixa: ciano, magenta, ouro, violeta. A cor acompanha a entidade, não a posição no ranking. A partir da quinta categoria, agrupar em "Outros" (`--m360-viz-other`, `#5B7491`). |
| Magnitude (sequencial) | `--m360-viz-seq-1` a `--m360-viz-seq-4`, de `#1A6FA8` a `#42C8F5` | Um só matiz, do escuro ao ciano. Usar em mapas de calor, intensidade e matrizes. |
| Polaridade (divergente) | `--m360-viz-div-neg` / `-mid` / `-pos` | Magenta para abaixo da referência, neutro no ponto médio e ciano para acima. |
| Estado | `--m360-success`, `--m360-warning`, `--m360-danger` | Só quando o dado significa bom, alerta ou ruim. Sempre acompanhado de rótulo. |

**Validação.** A paleta categórica passou nas seis checagens de cor sobre o marinho (`#01122A`) e a superfície (`#0B2340`):
- luminosidade OKLCH entre 0,48 e 0,70 e croma ≥ 0,10;
- separação para daltonismo (deuteranopia e protanopia) de ΔE ≥ 14,5 entre cores vizinhas e ΔE ≥ 22 para visão normal;
- contraste ≥ 3:1.

As três primeiras cores também passam a comparação de todos os pares. Por isso, dispersões, bolhas e matrizes usam no máximo três categorias.

**Acabamento.**
- **Traços e grade em tela:** linhas de 2 px, marcadores com pelo menos 8 px, cantos de 4 px na ponta das barras e 2 px de fundo entre segmentos vizinhos. Grade e eixos ficam discretos (`--m360-viz-grid`, `--m360-viz-axis`). No Reels, os valores aumentam conforme a seção seguinte.
- **Textos:** valores, rótulos e legendas usam as cores de texto da marca, nunca a cor da série. A identidade da série fica em uma marca colorida ao lado.
- **Legenda:** obrigatória a partir de duas séries. Até quatro séries, também se rotula diretamente.
- **Proibido:** dois eixos verticais com escalas diferentes, arco-íris e cores geradas além da paleta.

### Adaptação ao Reels 9:16

Os componentes de terceiros (ECharts, Nivo, Visx, RAWGraphs, D3, Cytoscape.js) são reescritos segundo estas oito regras. Os valores estão em px do quadro 1080 × 1920. No celular, o quadro aparece com cerca de 0,35× do tamanho, por isso traços e textos são cerca de 2,5× os valores de tela. A implementação fica em `producao_reels/assets/visualizacao_dados/shared/style.ts`.

| Regra | Padrão no Reels |
| --- | --- |
| 1. Tipografia e hierarquia | Inter em todos os textos. Título 64 px/850 (54 px acima de 48 caracteres), com filete dourado de 72 × 6 px acima. Subtítulo 30 px/450 em azul-claro de apoio. Número de destaque 120 px. Valores 40 px/800 com algarismos tabulares. Rótulos 28 px/600. Eixos e fonte 22 px. **Nenhum texto abaixo de 22 px.** |
| 2. Linhas e bordas | Grade, eixos e bordas: 2 px. Linha de série: 6 px. Séries de contexto: 4 px. Ligações de rede: 3 px. Marcadores com pelo menos 22 px. Cantos de 8 px na ponta das barras e de 6 px nos cartões. |
| 3. Espaçamentos e margens | Área segura: 210 px no topo, 90 px nas laterais e 390 px embaixo (área de legenda e interface do Instagram). Área útil de 900 × 1320 px. Escala de espaçamento: 8, 14, 24, 36, 56 e 80 px. Segmentos vizinhos são separados por 4 px de fundo. |
| 4. Legendas e indicadores | Legenda acima do gráfico, com amostra de 30 × 18 px e texto de 24 px na cor de apoio. No máximo 5 itens (4 categorias + "Outros"). Variações usam cor de estado, sempre com seta ou sinal e rótulo. |
| 5. Gradientes, sombras e transparências | Fundo em gradiente radial da superfície ao marinho. Painéis em gradiente da superfície, com borda de 2 px e sombra suave. Áreas com gradiente vertical de 42% a 2% de opacidade. Brilho ciano discreto só na série principal. Marcas fora de foco com 55% de opacidade; esmaecidas com 22%. |
| 6. Destaques | O dado citado pela narração (`highlightId`) fica em dourado editorial, com pulso único de 18 frames na chegada. Os demais ficam em tom de contexto. Um destaque por tela. |
| 7. Legibilidade no 9:16 | Por tela: até 8 barras, 4 séries, 24 nós, 64 células e rótulos de até 22 caracteres. Barras com pelo menos 28 px de espessura e células com pelo menos 72 px. Acima disso, agrupar em "Outros" ou dividir em mais telas. |
| 8. Compatibilidade com o Remotion | Todo movimento é função do frame (`useCurrentFrame`). Proibidos: `Math.random`, relógio, timers, transições e animações CSS. Layouts de força e de fluxo são calculados de forma síncrona e determinística, com semente fixa. Entrada, revelação e saída seguem o contrato `timing` da biblioteca. |

## Elementos gráficos

Incluída em 01/12/2026. Ícones, formas, setas, texturas, redes, objetos 3D e ilustrações de terceiros entram no Reels com a adaptação definida pelo tipo de elemento. A biblioteca fica em [`producao_reels/assets/elementos_graficos/`](../../../../producao_reels/assets/elementos_graficos/README.md).

| Elemento | Adaptação ao Design System | O que isso significa |
| --- | --- | --- |
| Ícones SVG | Integral | Cor única por token, aplicada em tempo de execução (`currentColor`, padrão ciano). Traço de 1,75 numa grade de 24 e pontas arredondadas. Nenhuma cor original permanece. |
| Formas geométricas | Integral | Redesenhadas em código, com espessura de traço do Reels e cores da paleta. |
| Setas e conectores | Integral | Redesenhados em código, com traço limpo, tracejado ou à mão. Dourado para apontar o foco da narração. |
| Elementos editoriais | Integral | Marcadores, cantoneiras e colchetes em dourado editorial ou ciano, desenhados por frame. |
| Redes e partículas | Integral | Reescritos sem WebGL, com pontos e linhas nos tons da marca e nós de destaque em dourado. |
| Objetos 3D | Seletiva | O volume e a luz do render são mantidos. Usa-se a variante que já conversa com a paleta (marinho e dourado) ou uma variante tingida na rampa da superfície ao ciano. |
| Texturas | Seletiva | Padrões gerados nos tons da marca, com opacidade de 3% a 50%, vinheta e deriva lenta. Nunca competem com o dado. |
| Ilustrações | Seletiva | A forma é mantida. Cores frias vão para a rampa ciano, cores quentes para a dourada e cinzas para as superfícies. Pele e cabelo de pessoas são preservados. Contornos escuros ficam claros sobre o marinho. |
| Objetos realistas | Preservar quando adequado | As cores originais são mantidas quando o objeto representa algo real (cédula, urna, prédio). Só se padroniza o enquadramento. Bandeiras sempre mantêm as cores oficiais. |

**Representação.** Pessoas usam os tons de pele médio-claro, médio e médio-escuro, nunca o amarelo genérico dos emojis.

**Adequação.** Ficam fora do acervo elementos incompatíveis com a comunicação institucional: bebidas alcoólicas, jogos de azar, armas, itens culturais fora de contexto e emojis com palavras em inglês. Símbolos oficiais (bandeiras e brasões de Minas Gerais, Belo Horizonte e Brasil) mantêm sempre as cores e proporções oficiais.

**Licenças.** Cada item registra fonte, licença, commit e SHA-256 no `catalogo.json` da pasta. Derivados do OpenMoji seguem a licença CC BY-SA 4.0, com atribuição obrigatória.

## Origem das definições

| Definição | Origem |
| --- | --- |
| Marinho `#01122A` e dourado `#EFBD5C` | Amostras das 23 artes de referência analisadas em 11/11/2026. São aproximações de imagens raster, sem alegação de recuperar códigos originais. |
| Ciano `#42C8F5`, branco e cores de apoio | Tokens preexistentes no projeto, preservados na consolidação da identidade. |
| Superfícies e efeitos | Escolhas de implementação coerentes com a paleta. |
| Inter | Fonte local disponível; referência de implementação, não identificação da fonte original. |
| Logotipos | Arquivos originais fornecidos ao projeto. |
| Paleta de visualização de dados | Calculada em 01/12/2026 em OKLCH a partir dos matizes da marca. Validada pelo método de checagem de paletas (faixas de luminosidade e croma, simulação de daltonismo Machado 2009 e contraste). |

## Arquivos oficiais

- `DESIGN.md`: diretrizes de identidade visual.
- `tokens.css`: valores de cor, família tipográfica e efeitos da marca.
- `index.html`: consulta visual da identidade e das logos.
- `docs.css`: apresentação da página de consulta, sem componentes de produção.
- `Logo Branca.png` e `Logoland.png`: logotipos originais.

Os valores compartilhados ficam em `tokens.css`. A página de consulta demonstra a identidade e não estabelece modelos de postagem.
