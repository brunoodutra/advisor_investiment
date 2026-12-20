---
name: CryptoDash Pro
description: Sistema visual unificado (landing como referência de marca). Tokens em frontend/shared/tokens.css.
colors:
  bg: "#0d1117"
  surface: "#161b22"
  surface-2: "#1c2128"
  border: "#30363d"
  border-strong: "#6e7681"
  text: "#f0f3f6"
  text-muted: "#8b949e"
  accent: "#d7ae58"
  on-accent: "#0d1117"
  profit: "#3fb950"
  loss: "#f85149"
  warn: "#d29922"
  danger-solid: "#b62324"
typography:
  ui: "Archivo Variable (eixo de largura nos títulos)"
  numbers: "IBM Plex Mono, tabular-nums"
  scale: ["0.6875rem", "0.75rem", "0.875rem", "1rem", "1.25rem", "1.5rem"]
rounded:
  table-kpi: "0"
  control: "4px"
  modal: "8px"
spacing: [4, 8, 12, 16, 24, 32]
---

# Regras

- Latão só em ação principal, foco e marca.
- Cor semântica só para P&L, estado do bot e modo. P&L sempre com sinal e seta, nunca só cor.
- Painéis planos com separadores de 1px; sem gradiente, sombra decorativa ou estética industrial.
- Modo PAPER/REAL sempre visível, vindo da API; desconhecido mostra "Modo —".
- Comando destrutivo, ou ligar o bot em REAL, confirma no próprio site com ambiente, posições e valores. Pausar nunca pede confirmação.
- Estados obrigatórios: carregando, vazio (ensina o que vai aparecer), erro com "Tentar de novo", dado antigo, sem acesso.
- Nunca exibir dado fictício como se fosse real.

# Telas

- **/login**: duas colunas (marca e formulário); uma no mobile.
- **Trade Bot**: barra de estado; 4 KPIs; posições, fechamentos e evolução na primeira dobra; abas Diagnóstico, Histórico e Logs, com período compartilhado.
- **Landing**: mantém o visual próprio; é a referência de marca.
- **Demais telas do dashboard**: ainda no visual antigo (F3/F4).
