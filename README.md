# Cartoon TV — Canal Linear Pessoal para HBO Max

*[Prefer English? Jump to the English Guide below.](#english-guide)*

Aplicativo desktop para Windows desenvolvido em Node.js + **Castlabs Electron** (`+wvcus` com Widevine CDM) que transforma o catálogo oficial da Max / HBO Max em um **canal de TV linear 24h**, com identidade visual inspirada na era **Check It (2010)** do Cartoon Network.

> Este projeto apenas controla a página oficial da Max dentro de uma `WebContentsView` autenticada pelo próprio usuário, ou seja, você precisa da sua própria conta com uma assinatura ativa HBO MAX (independente de qual tier seja). Não realiza download, proxy nem contorno de DRM.

---

## Prévia da Interface

### Splash Screen Animada (Check It 2010)
![Splash Screen Cartoon TV](docs/screenshots/splash.png)

### Guia Inferior ("Agora / A Seguir"), Marca d'Água Dinâmica e OSD de Volume
![Guia e OSD de Volume](docs/screenshots/overlay-guide.png)

### Vinheta de Encerramento ("A Seguir") e Confirmação de "TV Real"
![Aviso de TV Real e A Seguir](docs/screenshots/overlay-skip-modal.png)

*(O vídeo em si não aparece nas capturas porque o sinal da Max é protegido por Widevine DRM.)*

---

## Recursos

- **Widevine CDM nativo (`castlabs/electron-releases`):** inicialização garantida via `await components.whenReady()` e sessão persistente (`persist:max`) para fazer login uma única vez.
- **Programação Semanal e Faixas de Horário ([programming.json](programming.json)):**
  - `manha` (`06:00–12:00`): clássicos leves (*Tom e Jerry*, *Looney Tunes*, *Scooby-Doo*, *O Laboratório de Dexter*, *Johnny Bravo*, *As Meninas Superpoderosas*, *Mansão Foster*, etc.).
  - `tarde` (`12:00–18:00`): comédia e episódios de ~11 min (*Hora de Aventura*, *Apenas um Show*, *O Incrível Mundo de Gumball*, *Steven Universo*, *Clarêncio*, *Irmão do Jorel*, *Ursos Sem Curso*).
  - `acao` (`18:00–22:00`): ação e aventura (*Ben 10* e continuações, *Samurai Jack*, *Os Jovens Titãs*, *Liga da Justiça*, *Batman*).
  - `noite` (`22:00–06:00`): clima sombrio e Adult Swim (*Coragem, o Cão Covarde*, *Billy e Mandy*, *O Segredo Além do Jardim*, *Rick and Morty*, *Aqua Teen*).
- **Grade Determinística + Anti-Repetição:** usa a data local (`YYYY-MM-DD`) como seed determinística, evita repetir séries em sequência, registra episódios assistidos (`>= 80%` ou finalizados) em `watchedToday` para não repeti-los no mesmo dia e mantém histórico entre dias em `userData/history.json`.
- **Player Limpo + Overlay Transparente Click-Through:** oculta controles nativos da Max durante a reprodução, ajusta o volume direto na tag `<video>` com OSD estilo TV e memória de volume, move a marca d'água `CN` dinamicamente entre o canto inferior direito e o superior direito, e exibe a vinheta `"A SEGUIR EM 35S"` antes do fim de cada episódio.
- **Captura Rápida de Temporadas (`Ctrl+Shift+E`):** lê apenas os cards já renderizados no DOM da página da temporada aberta na Max (sem `fetch` nem scraping externo), evitando duplicatas e salvando direto no `catalog.json`.

---

## Dica: Áudio em Português (ou outro idioma)

Caso algum episódio comece em inglês e você queira assistir em **Português (Brasil)**:

1. Pressione **`Ctrl+Shift+U`** durante a reprodução para reexibir os controles nativos da HBO Max.
2. Abra o menu de **Áudio e Legendas** da própria HBO Max e selecione **Português (Brasil)** *(basta fazer isso **apenas 1 vez**, pois a Max salva a preferência no seu perfil)*.
3. Pressione **`Ctrl+Shift+U`** novamente para voltar ao modo TV limpo.

---

## Atalhos de Teclado

| Atalho | Ação |
|---|---|
| `Tab` ou `G` | Exibe/oculta o banner inferior **"Agora / A Seguir"** |
| `ArrowUp` / `ArrowDown` ou Scroll | Ajusta o volume (`±5%`) com OSD na tela |
| `M` | Alterna mudo |
| `Ctrl+Shift+T` | Ressincroniza imediatamente com a grade ao vivo |
| `Ctrl+Shift+N` | Abre o aviso de TV real em 2 etapas para pular de episódio |
| `Ctrl+Shift+U` | Reexibe/oculta temporariamente os controles nativos da Max |
| `Ctrl+Shift+E` | Captura os episódios visíveis da temporada aberta no `catalog.json` |
| `Ctrl+Shift+H` | Abre a página inicial da Max |
| `F11` | Alterna tela cheia |
| `F12` ou `Ctrl+Shift+I` | Abre/fecha o DevTools do player |

---

## Instalação e Execução (Windows x64)

Você pode baixar o instalador (`Cartoon TV Setup 1.0.0.exe`) ou a versão portátil (`CartoonTV-Portable-1.0.0-x64.exe`) diretamente na aba **Releases**, ou rodar pelo código-fonte:

```powershell
# 1. Instalar dependências (Castlabs Electron v45.5.0+wvcus + electron-builder)
npm install

# 2. Executar em modo desenvolvimento
npm start
```

### Gerar Executável (`.exe`)

```powershell
# Gera instalador NSIS + executável portátil em dist/
npm run build:win

# Ou apenas o portátil
npm run build:portable
```

#### Assinatura VMP de Produção (opcional, via castLabs EVS)

```powershell
python -m pip install castlabs-evs
python -m castlabs_evs.account signup

npm run build:dir
python -m castlabs_evs.vmp sign-pkg .\dist\win-unpacked
npm run build:from-unpacked
```

---

## Estrutura do Projeto

- `main.js` — Processo principal Electron, inicialização Widevine, `WebContentsView`, splash, overlay e IPC.
- `preload.js` — Controle do `<video>`, modo limpo, detecção de fim/80% assistido, volume, áudio `pt-BR` e extração passiva de temporada.
- `scheduler.js` — Motor determinístico de grade semanal, faixas de horário, `watchedToday` e anti-repetição.
- `splash.html` — Splash screen animada no estilo Check It (2010).
- `overlay.html` — Camada transparente de TV linear (marca d'água dinâmica, lower third, vinheta "A Seguir", volume OSD e modal de pulo).
- `catalog.json` — Catálogo de episódios agrupado por série em `camelCase`.
- `programming.json` — Regras de faixas de horário por dia da semana.
- `extractEpisodes.js` — Script opcional para colar manualmente no Console do DevTools.
- `build/icon.ico` — Ícone multi-resolução para o executável Windows.

---

<a id="english-guide"></a>

## English Guide

**Cartoon TV** is a Windows desktop application built with Node.js and **Castlabs Electron** (`+wvcus` with Widevine CDM support) that turns your official **Max / HBO Max** subscription into a personal 24/7 linear TV channel inspired by Cartoon Network's **Check It (2010)** era.

> **Disclaimer:** This app only controls the official Max web player inside an authenticated `WebContentsView`. It never downloads, proxies, or bypasses DRM.

### Quick Start (Windows x64)

1. **Download from Releases** (easiest): grab either `Cartoon TV Setup 1.0.0.exe` (installer) or `CartoonTV-Portable-1.0.0-x64.exe` (no install needed).
2. **First Launch:** sign in to your Max / HBO Max account once. Your session is stored locally in `%APPDATA%\max-cartoon-tv` (or `./userData` in dev mode) using a persistent `persist:max` partition.
3. **Enjoy 24/7 Linear TV:** the app ships with a pre-built catalog (`catalog.json`) and weekly time-of-day blocks (`programming.json`) covering morning classics, afternoon comedies, evening action, and late-night/Adult Swim blocks.

### Changing Audio / Subtitle Language

If an episode starts in a different language than you prefer:

1. Press **`Ctrl+Shift+U`** during playback to temporarily reveal HBO Max's native player controls.
2. Open Max's **Audio & Subtitles** menu and select your preferred language *(you only need to do this **once**, as Max saves the choice to your profile)*.
3. Press **`Ctrl+Shift+U`** again to hide the native controls and return to clean TV mode.

*(Note: episodes in the bundled `catalog.json` use Brazilian HBO Max watch URLs. If a show has a different URL in your region, open any season page inside the app with `Ctrl+Shift+H`, scroll through the episode list, and press `Ctrl+Shift+E` to automatically capture your region's episodes into `catalog.json`.)*

### Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Tab` or `G` | Show/hide the **"Now / Up Next"** lower-third guide |
| `ArrowUp` / `ArrowDown` or Mouse Wheel | Adjust volume (`±5%`) with TV OSD |
| `M` | Toggle mute |
| `Ctrl+Shift+T` | Resync immediately with the live daily schedule |
| `Ctrl+Shift+N` | Open the 2-step "Real TV" confirmation modal to skip to the next episode |
| `Ctrl+Shift+U` | Temporarily toggle HBO Max's native player controls on/off |
| `Ctrl+Shift+E` | Capture rendered episodes from the currently open Max season page into `catalog.json` |
| `Ctrl+Shift+H` | Navigate to Max home page |
| `F11` | Toggle fullscreen |
| `F12` or `Ctrl+Shift+I` | Toggle detached DevTools for the player view |

### Running & Building from Source

```powershell
# Install dependencies (Castlabs Electron v45.5.0+wvcus + electron-builder)
npm install

# Run in development mode
npm start

# Build Windows x64 NSIS installer + portable .exe (outputs to dist/)
npm run build:win

# Optional: production Widevine VMP signing via castLabs EVS
python -m pip install castlabs-evs
python -m castlabs_evs.account signup
npm run build:dir
python -m castlabs_evs.vmp sign-pkg .\dist\win-unpacked
npm run build:from-unpacked
```

### Customizing Your Channel

- **`catalog.json`:** episodes grouped by series in `camelCase` (`{ id, showTitle, episodeTitle, url, durationSeconds }`). Adding new seasons via `Ctrl+Shift+E` automatically deduplicates by URL.
- **`programming.json`:** map which series air in each time block (`manha` 06:00–12:00, `tarde` 12:00–18:00, `acao` 18:00–22:00, `noite` 22:00–06:00) for every day of the week.
- **Anti-Repetition (`userData/history.json`):** episodes watched past 80% or to completion are recorded in `watchedToday` so they will not repeat on the same day when reopening the app or resyncing (`Ctrl+Shift+T`), and recent days' history is deprioritized on following days.
