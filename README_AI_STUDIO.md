# Simulador 3D — Baile da Sailor (Pacote Modular para AI Studio)

Projeto modular em Vite + Three.js r128 com os **5 bonecos originais sem perdas** carregados externamente via `fetch('./models/character_pack_N.json')`, eliminando o limite de 10 MB do arquivo HTML único.

## Estrutura
- `index.html` — UI mínima (`Câmera ▾`, `Palco ▾`, `#phaseStrip` oculto, `Tela Cheia (H)`, seletor `Quinteto / 4 / 3 / 2 / B1 / B2 / B3 / B4 / Pug`)
- `src/styles.css` — estilos e filtros (`Psicodélico`, overlays RGB)
- `src/main.js` — motor Three.js, rig de 17 ossos, 9 coreografias fechadas, palco **Baile da Sailor**, regra da **4ª parede** e **Clipe Auto**
- `public/models/character_pack_1.json` — Boneco 1 (15.307 vértices, `u16`)
- `public/models/character_pack_2.json` — Boneco 2 / Saia & Botas (78.932 vértices, `u32`)
- `public/models/character_pack_3.json` — Boneco 3 / Torcedor BR (15.460 vértices, `u16`)
- `public/models/character_pack_4.json` — Boneco 4 (15.433 vértices, `u16`)
- `public/models/character_pack_5.json` — Boneco 5 / Pug Maromba (78.340 vértices, `u32`)

## Como rodar localmente
```bash
npm install
npm run dev
```

## Esqueleto de 17 ossos (manter compatível com JSON Rig!)
- `0: hips` (-1), `1: spine` (0), `2: chest` (1), `3: neck` (2), `4: head` (3)
- `5: shoulder_L` (2), `6: elbow_L` (5), `7: wrist_L` (6)
- `8: shoulder_R` (2), `9: elbow_R` (8), `10: wrist_R` (9)
- `11: thigh_L` (0), `12: knee_L` (11), `13: ankle_L` (12)
- `14: thigh_R` (0), `15: knee_R` (14), `16: ankle_R` (15)

### Sinais de rotação verificados
- `shoulder_L`: `rz > 0` SOBE | `rz < 0` DESCE | `ry < 0` FRENTE | `ry > 0` TRÁS
- `shoulder_R`: `rz < 0` SOBE | `rz > 0` DESCE | `ry > 0` FRENTE | `ry < 0` TRÁS
- `elbow_L`: `ry < 0` dobra p/ frente/dentro | `elbow_R`: `ry > 0` dobra p/ frente/dentro

## Prompt pronto para colar no AI Studio
> Importei o projeto modular `danca-baile-da-sailor-3d` (Vite + Three.js r128) com 5 bonecos em `public/models/character_pack_1..5.json`. Preserve exatamente o rig de 17 ossos, o exportador `JSON Rig`, os sinais de rotação de ombros/cotovelos, a caixa fechada nos 4 lados com ocultação automática da 4ª parede, o palco **Baile da Sailor**, o **Clipe Auto** travado no `spine` e o carregamento sem perdas dos 5 bonecos. Como próximo passo, separe `src/main.js` em módulos limpos (`src/dances/`, `src/stage/`, `src/camera/`, `src/rig/`) sem mudar o visual nem o comportamento.

## Publicação automática no GitHub Pages
1. Suba esta pasta para um repositório no GitHub (`branch main`).
2. Vá em **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. O workflow `.github/workflows/deploy.yml` faz `npm run build` e publica automaticamente.
4. Para usar os 5 bonecos dentro do AI Studio, basta trocar `const MODELS_BASE_URL = './models';` no topo de `src/main.js` pela URL `https://SEU_USUARIO.github.io/SEU_REPO/models`.
