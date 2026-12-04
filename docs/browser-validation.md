# Validação no navegador — MANDATO 360

Data: 18/11/2026. Aplicação de produção Next.js 16.4.6, executada com Node.js.
Ferramentas: Taste 2.5.0 e Playwright 1.65.1, com Google Chrome headless no Windows.

## Resultado

**34 testes de navegador aprovados, sem falhas, testes ignorados ou novas tentativas automáticas.**
Lint, TypeScript estrito, 21 testes unitários e build de produção também aprovados.
Os testes de navegador capturam erros de JavaScript em todos os casos; as visitas
normais não registraram respostas de mídia quebradas nem rolagem horizontal.

A auditoria de desempenho ainda reprova o orçamento de transferência da Taste,
principalmente pelos vídeos HQ. Há também uma observação visual sobre o botão
flutuante no celular, descrita abaixo. A aprovação funcional não encerra esses
pontos de otimização.

## Cobertura

| Área | Verificação executada |
| --- | --- |
| Responsividade | 320×780, 390×844, 768×1024, 820×1180, 821×900, 1024×768 e 1440×900 |
| Carregamento | Idioma, título, heading principal, imagens visíveis, ausência de erros JavaScript e de overflow horizontal |
| Navegação | Âncoras abaixo do cabeçalho, menu mobile, Escape, toque externo, fechamento ao navegar e troca de breakpoint |
| Galerias | Quatro módulos, 15 capturas desktop e 19 mobile; todas as 34 imagens carregadas e suas legendas conferidas |
| Desktop | Setas, Home/End, retorno cíclico, cliques rápidos, arraste e galerias com duas imagens |
| Celular | Setas com limites, teclado, swipe horizontal real sintetizado no Chromium e rolagem vertical da página |
| Ampliação | Abertura com mouse/toque, zoom, arraste, tecla 0, foco contido, Tab/Shift+Tab, Escape, fechamento pelo fundo e retorno do foco |
| Mudança de tamanho | Diálogo aberto durante a troca desktop/celular e retorno do foco à galeria visível |
| Erros | PNG original bloqueado: mensagem, controles desabilitados, fechamento e nova tentativa; vídeo bloqueado: capa preservada |
| Vídeo | Autoplay sem som, pausa escolhida, troca da fonte por largura e preservação da pausa |
| Movimento reduzido | Ausência de download inicial do vídeo, reprodução após ação explícita e troca de imagens sem animação |
| Sem JavaScript | Navegação e conteúdo disponíveis em desktop/celular e abertura nativa dos PNGs originais |
| Contato | URL central, nova aba e atributos de proteção nos links |
| Rotas | Home, `/dashboard`, `/api/health` e retorno 404 para página inexistente |
| Imagens de interface | Logos e ícone de contato carregados com arquivos servidos abaixo de 40 KB |

Os gestos foram sintetizados por `Input.dispatchTouchEvent` no Chrome com
emulação de toque. A visita ao dashboard usou uma URL de teste configurada no
servidor; o serviço Streamlit real não foi acessado.

## Correções realizadas

### Contraste dos botões de contato

O texto branco sobre verde tinha contraste **1,98:1**. A cor do texto passou para
o tom escuro já presente na identidade, chegando a **9,81:1** no estado normal.
O teste verifica pelo menos 4,5:1 também em hover, foco e pressionamento.
O critério usado é o [mínimo de contraste da WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).

### Peso das logos e do ícone de contato

Essas imagens passaram a usar `next/image`, com tamanhos de exibição informados.
Os arquivos originais em `public/` permanecem intactos.

| Imagem | Original | Resposta WebP medida |
| --- | ---: | ---: |
| Ícone WhatsApp | 937.655 bytes | 2.068 bytes, largura de 64 px |
| Logo | 66.327 bytes | 4.154 bytes, largura de 256 px |

Os testes confirmaram o carregamento dessas imagens, inclusive no rodapé, e a
alternativa sem JavaScript. As dependências nativas de imagens para Linux estão
presentes no `package-lock.json` para a futura construção no EasyPanel.

## Resultados da Taste

### Inspeção de consistência

A execução completa inicial cobriu 1440, 1024, 820, 768 e 390 px e registrou
133 FAIL e 18 WARN. Depois das correções, uma execução rápida em 1440 e 390 px
registrou 47 FAIL e 14 WARN, com **zero apontamentos de contraste**.
As contagens têm escopos diferentes e não devem ser comparadas como uma taxa de
melhoria. O modo rápido omite partes das verificações de movimento e interação;
essas áreas foram exercitadas pelo Playwright.

Classificação dos apontamentos:

- Alturas de uma ou duas telas, bordas únicas, ausência de legendas, alinhamentos
  internos e regras de copy pertencem ao modelo visual da Taste. A landing atual
  mantém seus módulos, cards e legendas, com conteúdo e estrutura existentes.
- Inclinação 3D e prévias fora da imagem central pertencem ao coverflow. A página
  não apresentou overflow horizontal; suas interações foram testadas.
- Imagens de slides ainda não visitados são carregadas sob demanda. O Playwright
  percorreu e confirmou o carregamento de todas as 34 capturas.
- O aviso inicial de vídeo sem pausa foi confrontado com o controle existente:
  o Playwright confirmou pausa, retomada, tratamento de erro e movimento reduzido.
- O aviso de imagens não lazy inclui o cabeçalho e o contato fixos, que permanecem
  no viewport e são carregados de forma imediata.

**Observação visual pendente:** em algumas posições de rolagem a 390 px, o botão
flutuante do WhatsApp cobre parte de uma linha da legenda. A interação continua
disponível; a posição/comportamento desse botão merece uma revisão específica.
Evidência: [`390-04-nav-covers.jpg`](../.qa/taste/consistency-after/390-04-nav-covers.jpg).

### Checador de layout dedicado

Esse checador exige a classe `.wrap`; a landing usa `.conteiner`. A tentativa com
capturas encerrou com erro ao acessar uma lista de seções ausente. Sem capturas,
o mesmo script concluiu as sete larguras e registrou a falta de `.wrap` em todas,
com `overflowX: false` nas sete. Essa execução é limitada pelo contrato do modelo;
as medidas funcionais e as capturas reais das sete larguras foram feitas pelo
Playwright. Os arquivos da skill não foram alterados para mudar o resultado.

### Desempenho

Três amostras por largura, em navegador isolado, com rolagem pela página.
Os valores de transferência incluem os recursos dessa visita simulada.

| Medida | Desktop 1440 px | Celular 390 px |
| --- | ---: | ---: |
| Transferência total | 5.520,5 KiB | 4.261,4 KiB |
| Vídeo | aproximadamente 3.527 KiB | aproximadamente 3.316 KiB |
| Imagens | 1.757,6 KiB | 709,5 KiB |
| Maior imagem | 155,7 KiB | 143,3 KiB |
| CLS observado | 0,005 | 0,000 |
| Requisições quebradas | 0 | 0 |

O resultado final foi **2 FAIL e 7 WARN**. Os dois FAIL correspondem ao total
transferido, acima do orçamento de 3.000 KiB da Taste. O vídeo sozinho supera
esse limite nas duas larguras. A otimização das imagens eliminou os FAIL de
maior imagem e de bytes de imagens; o peso do vídeo HQ continua pendente.

Há avisos sobre JavaScript processado, volume de imagens desktop e a heurística
de lazy loading dos elementos fixos. A máquina estava ocupada durante a última
medição; tempos locais de CPU não representam usuários reais nem a rede do
domínio publicado. Os bytes e os avisos de transferência são os resultados
objetivos para orientar a próxima otimização.

## Reproduzir e consultar evidências

Com Google Chrome instalado:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run test:browser
```

Para usar o Chromium distribuído pelo Playwright:

```powershell
npx.cmd playwright install chromium
$env:PLAYWRIGHT_CHANNEL = "chromium"
npm.cmd run test:browser
```

O teste inicia o servidor standalone em loopback na porta 3173 e usa um único
navegador por vez. A configuração está em `playwright.config.mjs`; os casos ficam
em `tests/browser/`. O relatório HTML pode ser aberto com:

```powershell
npx.cmd playwright show-report .qa/browser/html
```

Evidências locais, geradas pelos comandos e ignoradas pelo Git:

- [Resultado Playwright em JSON](../.qa/browser/results.json) e [relatório HTML](../.qa/browser/html/index.html).
- [Captura desktop](../.qa/browser/screenshots/1440-first.png), [celular](../.qa/browser/screenshots/390-first.png) e [ampliação](../.qa/browser/screenshots/lightbox-mobile.png).
- [Taste completa inicial](../.qa/taste/consistency/report.json), [revisão rápida](../.qa/taste/consistency-after/report.json), [layout](../.qa/taste/layout.json) e [desempenho](../.qa/taste/performance.json).

O conteúdo JSON, as 153 mídias originais, a skill Taste e seus materiais de apoio
foram conferidos por SHA-256 e permanecem iguais às origens.

## Limites da validação

Celulares foram emulados; aparelhos físicos, Safari e Firefox não foram
exercitados. A troca real de abas também ficou fora da comprovação em navegador:
esta versão headless manteve `document.hidden` falso ao alternar páginas. Essa
lógica de pausa continua coberta pelos testes unitários com APIs simuladas.

A imagem Docker e o domínio público ficam para a publicação no EasyPanel,
conforme solicitado. Docker local não foi usado na validação.
