---
name: Trade Bot Operator Desk
description: Private operator blotter for CryptoDash Pro Trade Bot — open risk, last closes, and equity in the first viewport; commands as chrome.
colors:
  ground: "#0d1117"
  panel: "#161b22"
  panel-2: "#1c2128"
  hair: "#30363d"
  ink: "#f0f3f6"
  muted: "#8b949e"
  run: "#238636"
  run-hi: "#3fb950"
  danger: "#da3633"
  danger-hi: "#f85149"
  caution: "#d29922"
  focus: "#58a6ff"
typography:
  body:
    fontFamily: "Sora, system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 400
    lineHeight: 1.4
  headline:
    fontFamily: "Sora, system-ui, sans-serif"
    fontSize: "1.15rem"
    fontWeight: 600
    letterSpacing: "-0.02em"
  mono:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontWeight: 600
  scale:
    label: "0.6875rem"
    ui: "0.75rem"
    compact: "0.85rem"
    body: "0.95rem"
    headline: "1.15rem"
    lead: "1.35rem"
rounded:
  none: "0"
  mark: "1px"
spacing:
  page: "1rem 1.25rem 2.5rem"
  panel: "0.9rem 1rem 1rem"
  desk-gap: "1rem"
components:
  status-bar: Slim bar with lamp, name, status pill, PAPER/REAL badge, RUN / Fechar Tudo / Configurar as chrome
  kpi-strip: Four lead cells — open P&L, invested, realized, today — hairline grid; extra metrics behind Mais métricas
  open-panel: Primary blotter — compact roster; detail only after a row is selected
  recent-feed: Last closed cycles BUY→SELL with reason and signed P&L
  equity-panel: Chart dock under recent feed — Equity / Drawdown / P&L diário one-click switch
  more-tabs: Histórico, Desempenho, Mercado, Roster, Logs
named_rules:
  - Open positions, last closes, and a chart live in the first viewport; never bury opens or equity behind a tab as the only path
  - Side on closed trades is a cycle (BUY→SELL), not a lone BUY badge
  - Color only for P&L sign, BUY/SELL legs, run/pause/error status, and the operating-mode badge; losses and wins also carry a signed number and LUCRO/PREJUÍZO
  - Operating mode (PAPER/REAL · SPOT/FUTUROS) is always visible in the fascia, sourced from the API's environment block; REAL is danger-colored, PAPER is caution, unknown says "Modo —" instead of guessing
  - Destructive commands (Fechar Tudo, per-symbol close) confirm in-skin with position count, exposure, open P&L and resulting state — never native confirm()
  - Command outcomes persist as dismissible banners in Logs; toasts are ephemeral only
  - Flat panels and 1px hairlines — no industrial bevels, glass, or mushroom e-stop costume
  - Keep every existing JS ID (controls, KPIs, tables, charts, modals)
scope: "#trade-bot-page only; rest of CryptoDash unchanged"
replaces: Trade Bot HMI
---
