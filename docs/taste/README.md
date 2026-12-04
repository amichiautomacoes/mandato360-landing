# Taste — cópia local

A Taste 2.5.0 foi copiada do projeto
`D:\Ativos Tecnologia\land_comercial\ativos_ecommerce_data_platform`
em 18/11/2026.

## Pacote da skill

Ponto de entrada: [SKILL.md](../../.agents/skills/design-taste-frontend/SKILL.md).

A pasta `.agents/skills/design-taste-frontend/` contém os 1.617 arquivos
originais: instruções, assets, biblioteca de paletas e tipografia, 17 referências
e scripts de inspeção, captura e verificação. A cópia preserva os bytes dos
arquivos de origem.

A skill informa como requisitos Node.js 22 ou superior e Chrome, Edge ou
Chromium; ffmpeg é opcional.

## Material complementar

Em [`reference-project/`](reference-project/) estão preservados:

- `AGENTS.md`, com as regras de uso da Taste no projeto de origem.
- `README.md` e `package.json`, com o contexto e a configuração daquele projeto.
- `scripts/`, incluindo os verificadores Taste e o adaptador de navegador
  `lib/taste-cdp.mjs`.
- `docs/`, com os planos, auditorias, decisões e documentação de implementação.
- `.qa/`, com os relatórios, capturas, scripts auxiliares e registros históricos.

Os resultados arquivados documentam o projeto de origem. Os scripts específicos
dele usam URLs, seletores, caminhos e critérios que precisam ser adaptados antes
de avaliar o MANDATO360. O `AGENTS.md` original fica junto desse material como
referência das regras aplicadas naquele trabalho.

O perfil temporário de navegador `.qa/chrome-reference/` foi excluído da cópia:
ele contém cache e dados de sessão, fora do pacote da skill e dos relatórios.

## Conferência da cópia

[`import-manifest.json`](import-manifest.json) registra a origem, o destino,
o tamanho e o SHA-256 de cada arquivo copiado. A importação compara cada cópia
com a origem e verifica se o arquivo de origem permaneceu igual durante a
operação.

A importação apenas disponibiliza a skill e seu material de apoio. A aplicação
das suas orientações à landing faz parte de uma etapa posterior.
