# Editor de layout da tela do ativo

Código: `frontend/dashboard/assetLayoutModel.js` (regras puras), `assetLayoutEditor.js` (DOM/eventos), `assetLayoutEditor.css`, grade em `assetLayout.js`.

## Uso
Botão **Personalizar tela** ao lado do título do ativo → modo edição: cada bloco ganha contorno, rótulo, alça de mover (✥, canto superior esquerdo) e de redimensionar (◢, canto inferior direito), ambas com 44×44 px. Barra fixa: **Salvar**, **Cancelar**, **Restaurar padrão** (confirmação inline, sem `window.confirm`; só vale ao salvar). O conteúdo dos blocos fica `inert` durante a edição. Fora do modo edição nada muda.

## Regras
- Grade de 12 colunas; `x`, `w`, `y`, `h` inteiros; `x+w ≤ 12`; `h` de 1 a 12; `y` de 0 a 30 ao posicionar.
- Largura mínima: gráfico 4 colunas, demais 3. Valores fora do limite são encaixados (clamp), não rejeitados.
- **Colisão (regra única):** o bloco movido/redimensionado fica exatamente onde foi solto; os blocos que ele sobrepõe são empurrados para baixo, em cascata, na ordem de leitura (y, x). Ninguém sobe sozinho; só linhas inteiras vazias são removidas. Nunca há sobreposição e o resultado sempre passa em `isValidLayout` (se algo falhar, devolve o layout anterior).
- Durante o arrasto só o fantasma tracejado mostra a posição final; o layout muda ao soltar. Esc cancela o arrasto.
- Redimensionar mantém o canto superior esquerdo. As linhas da grade crescem com o conteúdo (o gráfico tem `min-height`; não há realimentação de altura).

## Teclado
Em modo edição cada bloco é focável (Tab). Enter/Espaço: entra em *mover*; de novo: alterna *mover* ↔ *redimensionar*. Setas movem/redimensionam 1 passo. Esc desfaz a ação atual (volta ao estado do início do modo); sair do bloco com Tab confirma. Cada passo é anunciado em `aria-live="polite"`: «Gráfico: coluna 4, largura 9, linha 1, altura 2» (+ «Outros blocos foram empurrados para baixo.» ou «limite alcançado»). Foco visível pelo token `--focus`.

## Persistência e responsivo
- Salvar: `saveLayout` (localStorage, `cryptodash.assetLayout.v1`) e aplica com `applyLayout`. Cancelar descarta. Layout salvo inválido = padrão.
- Abaixo de 1200px (grade de 1 coluna) o botão some e o editor não abre; se a janela estreitar durante a edição, sai descartando. Sair da página do ativo também descarta.

## Extensão futura (conta/Supabase) — não implementado
`setLayoutSyncHook(fn)` (exportada por `assetLayoutEditor.js`): `fn(layout)` é chamada após cada Salvar. Para sincronizar: gravar em tabela por usuário (RLS) dentro do gancho; no carregamento, buscar o layout remoto, validar com `normalizeLayout` e gravar com `saveLayout` antes de `initAssetLayout()`. Erros do gancho são ignorados; o local continua valendo.
