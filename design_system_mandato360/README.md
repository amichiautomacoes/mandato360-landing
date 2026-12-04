# MANDATO 360 — Identidade visual 2.1

Este é o **design system oficial de identidade visual** do MANDATO 360. Define cores, logos, referência tipográfica e linguagem de acabamento.

Abra [index.html](index.html) para consultar a identidade visual ou leia [DESIGN.md](DESIGN.md). Os recursos são locais.

## Conteúdo

- [DESIGN.md](DESIGN.md): diretrizes de identidade e origem das definições.
- [tokens.css](tokens.css): cores por função, família tipográfica e efeitos da marca, incluindo a paleta de visualização de dados (`--m360-viz-*`).
- [Logo Branca.png](<Logo Branca.png>): assinatura original para fundos escuros.
- [Logoland.png](Logoland.png): assinatura colorida original para fundos com contraste adequado.
- `index.html` e `docs.css`: página de consulta da identidade. O CSS apresenta apenas essa documentação.

## Responsabilidade

Montagem, formatos, sequência, layouts, margens, tamanho dos textos, escolha de assets e produção dos carrosséis pertencem a [arte.md](../../../skill/carrosel/arte.md), à [direção visual](../../../conteudo/mandato_360/referencias_mandato360/direcao_visual.md) e ao roteiro de cada postagem.

Em 13/11/2026, os antigos componentes de montagem, exemplos de feed/story e capturas de verificação foram removidos do design system.

## Conferência

Na raiz do projeto:

```powershell
& '.agents/venv/Scripts/python.exe' scripts/verificar_design_system.py
```

A conferência verifica links locais, logos, tokens, contraste e a página de consulta em desktop e celular. Os resultados ficam em `tmp/verificacao_identidade_mandato360/`, fora desta pasta.
