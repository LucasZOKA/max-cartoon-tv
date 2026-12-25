const { contextBridge, ipcRenderer } = require('electron');

if (window.location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('tvSplash', {
    onUpdateInfo: (callback) => {
      ipcRenderer.on('splash:update-info', (_event, payload) => callback(payload));
    },
    onHide: (callback) => {
      ipcRenderer.on('splash:hide', () => callback());
    }
  });

  contextBridge.exposeInMainWorld('tvOverlay', {
    onProgramUpdate: (callback) => {
      ipcRenderer.on('overlay:program-update', (_event, payload) => callback(payload));
    },
    onTimeSync: (callback) => {
      ipcRenderer.on('overlay:time-sync', (_event, payload) => callback(payload));
    },
    onToggleBanner: (callback) => {
      ipcRenderer.on('overlay:toggle-banner', (_event, payload) => callback(payload));
    },
    onUpNextBumper: (callback) => {
      ipcRenderer.on('overlay:up-next-bumper', (_event, payload) => callback(payload));
    },
    onUpNextHide: (callback) => {
      ipcRenderer.on('overlay:up-next-hide', () => callback());
    },
    onVolumeUpdate: (callback) => {
      ipcRenderer.on('overlay:volume-update', (_event, payload) => callback(payload));
    },
    onCatalogToast: (callback) => {
      ipcRenderer.on('overlay:catalog-toast', (_event, payload) => callback(payload));
    },
    onOpenSkipConfirm: (callback) => {
      ipcRenderer.on('overlay:open-skip-confirm', (_event, payload) => callback(payload));
    },
    onCloseSkipConfirm: (callback) => {
      ipcRenderer.on('overlay:close-skip-confirm', () => callback());
    },
    setVolume: (volume, showOsd = true) => {
      ipcRenderer.send('volume:set', { volume, muted: volume <= 0, showOsd });
    },
    adjustVolume: (delta) => {
      ipcRenderer.send('volume:adjust', { delta });
    },
    toggleMute: () => {
      ipcRenderer.send('volume:toggle-mute');
    },
    setOverlayInteractive: (interactive) => {
      ipcRenderer.send('overlay:set-interactive', Boolean(interactive));
    },
    notifySkipModalState: (isOpen) => {
      ipcRenderer.send('overlay:skip-modal-state', Boolean(isOpen));
    },
    skipToNextProgram: () => {
      ipcRenderer.send('channel:skip-next');
    }
  });
} else {
  const cleanModeClass = 'cnTvPlayerCleanMode';
  const cleanStyleId = 'cnTvCleanPlayerStyle';
  const volumeStep = 0.05;

  // :not(video):not(:has(video)) impede que qualquer regra oculte o <video> ou um container pai dele
  const safeUiGuard = ':not(video):not(:has(video)):not(.shaka-text-container):not([data-testid*="text-track" i]):not([class*="text-track" i])';

  const hiddenUiSelectors = [
    'button',
    '[role="slider"]',
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[role="menu"]',
    '[role="radiogroup"]',
    '[role="tooltip"]',
    '[role="status"]',
    '[role="alert"]',
    'input[type="range"]',
    'google-cast-launcher',
    '[data-testid*="skip" i]',
    '[data-testid*="scrubber" i]',
    '[data-testid*="seek" i]',
    '[data-testid*="controls" i]',
    '[data-testid*="cast" i]',
    '[data-testid*="up-next" i]',
    '[data-testid*="upNext" i]',
    '[data-testid*="next-episode" i]',
    '[data-testid*="gradient" i]',
    '[data-testid*="scrim" i]',
    '[data-testid*="back-button" i]',
    '[data-testid*="backButton" i]',
    '[data-testid*="play-button" i]',
    '[data-testid*="pause-button" i]',
    '[data-testid*="settings" i]',
    '[data-testid*="popover" i]',
    '[data-testid*="drawer" i]',
    '[data-testid*="modal" i]',
    '[data-testid*="tooltip" i]',
    '[data-testid*="toast" i]',
    '[data-testid*="banner" i]',
    '[data-testid*="notification" i]',
    '[data-testid*="audio" i]',
    '[data-testid*="caption-settings" i]',
    '[data-testid*="subtitle-settings" i]',
    '[aria-label*="Ignorar" i]',
    '[aria-label*="Pular" i]',
    '[aria-label*="Skip" i]',
    '[aria-label*="Voltar" i]',
    '[aria-label*="Back" i]',
    '[aria-label*="Transmitir" i]',
    '[aria-label*="Cast" i]',
    '[aria-label*="Reproduzir" i]',
    '[aria-label*="Pausar" i]',
    '[class*="Scrubber"]',
    '[class*="SeekBar"]',
    '[class*="ProgressBar"]',
    '[class*="SkipIntro"]',
    '[class*="SkipButton"]',
    '[class*="BackButton"]',
    '[class*="CastButton"]',
    '[class*="Gradient"]',
    '[class*="Scrim"]',
    '[class*="UpNext"]',
    '[class*="ControlsBar"]',
    '[class*="PlayerControls"]',
    '[class*="PlayerHeader"]',
    '[class*="PlayerFooter"]',
    '[class*="Popover"]',
    '[class*="Tooltip"]',
    '[class*="Toast"]',
    '[class*="Notification"]',
    '[class*="SettingsMenu"]',
    '[class*="AudioSubtitle"]',
    '[class*="CaptionSettings"]',
    '[class*="SubtitleSettings"]'
  ];

  const hiddenUiRule = hiddenUiSelectors
    .map((selector) => `html.${cleanModeClass} ${selector}${safeUiGuard}`)
    .join(',\n    ');

  const cleanPlayerCss = `
    html.${cleanModeClass},
    html.${cleanModeClass} body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      overflow: hidden !important;
      background: #000000 !important;
      cursor: none !important;
    }

    html.${cleanModeClass}::-webkit-scrollbar,
    html.${cleanModeClass} *::-webkit-scrollbar {
      display: none !important;
      width: 0 !important;
      height: 0 !important;
    }

    html.${cleanModeClass} video {
      display: block !important;
      visibility: visible !important;
      opacity: 1 !important;
      width: 100% !important;
      height: 100% !important;
      max-width: 100vw !important;
      max-height: 100vh !important;
      object-fit: contain !important;
      background: #000000 !important;
    }

    ${hiddenUiRule} {
      display: none !important;
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }

    html.${cleanModeClass} .cnTvHiddenNotice {
      display: none !important;
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
  `;

  let activeTarget = null;
  let activeVideo = null;
  let hasAppliedSeek = false;
  let hasVerifiedSeek = false;
  let hasNotifiedEnd = false;
  let hasMarkedWatched = false;
  let seekAppliedAt = 0;
  let hasTriggeredUpNext = false;
  let hasHiddenUpNext = false;
  let maxObservedDuration = 0;
  let lastTimeSyncSentAt = 0;
  let lastDiagnosticLogAt = 0;
  let lastObservedUrl = '';
  let lastReportedWatchKey = '';
  let reportedDurationUrl = '';
  let hasSignaledVideoReady = false;
  let audioConfirmedUrl = '';
  let audioAttemptCount = 0;
  let isCheckingAudioMenu = false;
  let isTemporarilyMutedForAudioSwitch = false;
  let isCleanUiEnabled = true;
  let desiredVolume = 0.8;
  let desiredMuted = false;
  let observer = null;
  let pollIntervalId = null;

  function isEditableTarget(target) {
    if (!target) {
      return false;
    }

    const tagName = target.tagName ? target.tagName.toUpperCase() : '';
    return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT' || target.isContentEditable;
  }

  function isWatchPage() {
    const pathname = window.location.pathname.toLowerCase();
    return pathname.includes('/video/watch') || pathname.includes('/player') || pathname.includes('/watch');
  }

  function hasRenderableVideo() {
    return Boolean(
      activeVideo &&
      activeVideo.isConnected &&
      activeVideo.readyState >= 2 &&
      activeVideo.videoWidth > 0 &&
      activeVideo.videoHeight > 0
    );
  }

  function applyVolumeToVideo(video) {
    const targetVideo = video || activeVideo;
    if (!targetVideo || !targetVideo.isConnected) {
      return;
    }

    const safeVolume = Math.min(1, Math.max(0, Number(desiredVolume) || 0));
    targetVideo.volume = safeVolume;
    targetVideo.muted = isTemporarilyMutedForAudioSwitch ? true : Boolean(desiredMuted);
  }

  function normalizeTitleCandidate(rawText) {
    if (!rawText) {
      return '';
    }

    const cleaned = String(rawText)
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*[-|•]\s*(Max|HBO Max).*$/i, '')
      .replace(/^(Assistir|Watch)\s+/i, '')
      .trim();

    const isGenericHeading = /^(max|hbo max|home|in[ií]cio|reproduzir|play|os imperd[ií]veis|o que voc[eê] achou|mais como|epis[oó]dios|detalhes)/i.test(cleaned);
    if (!cleaned || isGenericHeading) {
      return '';
    }

    return cleaned;
  }

  function extractPageMediaMetadata() {
    let showTitle = '';
    let episodeTitle = '';

    if (navigator.mediaSession && navigator.mediaSession.metadata) {
      const meta = navigator.mediaSession.metadata;
      const metaArtist = normalizeTitleCandidate(meta.artist || meta.album);
      const metaTitle = normalizeTitleCandidate(meta.title);

      if (metaArtist && metaTitle && metaArtist.toLowerCase() !== metaTitle.toLowerCase()) {
        showTitle = metaArtist;
        episodeTitle = metaTitle;
      } else if (metaTitle) {
        showTitle = metaTitle;
      }
    }

    // Usa textContent para ler os titulos do DOM mesmo quando cleanMode oculta o HUD visualmente
    if (!showTitle) {
      const showSelectors = [
        '[data-testid*="series-title" i]',
        '[data-testid*="show-title" i]',
        '[data-testid*="player-title" i]',
        '[data-testid*="video-title" i]',
        '[data-testid*="metadata-title" i]',
        '[class*="SeriesTitle"]',
        '[class*="PlayerTitle"]',
        'h1'
      ];

      for (const selector of showSelectors) {
        const element = document.querySelector(selector);
        const text = normalizeTitleCandidate(element && element.textContent);
        if (text) {
          showTitle = text;
          break;
        }
      }
    }

    if (!episodeTitle) {
      const episodeSelectors = [
        '[data-testid*="episode-title" i]',
        '[data-testid*="player-subtitle" i]',
        '[data-testid*="metadata-subtitle" i]',
        '[class*="EpisodeTitle"]',
        '[class*="PlayerSubtitle"]'
      ];

      for (const selector of episodeSelectors) {
        const element = document.querySelector(selector);
        const text = normalizeTitleCandidate(element && element.textContent);
        if (text && text.toLowerCase() !== showTitle.toLowerCase()) {
          episodeTitle = text;
          break;
        }
      }
    }

    if (!showTitle) {
      const pageTitle = normalizeTitleCandidate(document.title);
      if (pageTitle) {
        const separatorMatch = pageTitle.match(/^(.+?)\s*[:|-]\s*(.+)$/);
        if (separatorMatch) {
          showTitle = separatorMatch[1].trim();
          episodeTitle = episodeTitle || separatorMatch[2].trim();
        } else {
          showTitle = pageTitle;
        }
      }
    }

    return { showTitle, episodeTitle };
  }

  function reportWatchState(source, video, forceBanner = false) {
    if (!isWatchPage()) {
      return;
    }

    const targetVideo = video || activeVideo;
    const metadata = extractPageMediaMetadata();
    const durationSeconds = targetVideo && Number.isFinite(targetVideo.duration) && targetVideo.duration > 15 && targetVideo.duration < 36000
      ? targetVideo.duration
      : 0;
    const currentTime = targetVideo && Number.isFinite(targetVideo.currentTime)
      ? Math.max(0, targetVideo.currentTime)
      : 0;

    const reportKey = `${window.location.href}|${metadata.showTitle}|${metadata.episodeTitle}`;
    if (!forceBanner && reportKey === lastReportedWatchKey) {
      return;
    }

    lastReportedWatchKey = reportKey;
    ipcRenderer.send('player:watch-detected', {
      url: window.location.href,
      showTitle: metadata.showTitle,
      episodeTitle: metadata.episodeTitle,
      currentTime,
      durationSeconds,
      source,
      forceBanner
    });
  }

  function sendAudioLog(message) {
    ipcRenderer.send('player:audio-log', message);
  }

  function isPortugueseLabel(text) {
    if (!text) {
      return false;
    }

    return /(portugu[eê]s|portuguese|\bpt-?br\b|\bpt\b)/i.test(text);
  }

  function isAudioDescriptionLabel(text) {
    if (!text) {
      return false;
    }

    return /(audiodescri|audio\s*description|\bad\b|descritivo)/i.test(text);
  }

  function isOptionSelected(element) {
    if (!element) {
      return false;
    }

    if (
      element.getAttribute('aria-checked') === 'true' ||
      element.getAttribute('aria-selected') === 'true' ||
      element.getAttribute('aria-pressed') === 'true' ||
      element.getAttribute('data-selected') === 'true'
    ) {
      return true;
    }

    const checkedInput = element.querySelector('input:checked');
    return Boolean(checkedInput);
  }

  function containsSubtitlesHeading(container) {
    if (!container) {
      return false;
    }

    const headings = container.querySelectorAll('h1, h2, h3, h4, p, span, div');
    for (const node of headings) {
      const text = (node.textContent || '').trim();
      if (/^(legendas?|subtitles?|captions?|closed\s*captions?)$/i.test(text)) {
        return true;
      }
    }
    return false;
  }

  function findAudioMenuContainer() {
    const candidates = Array.from(document.querySelectorAll(
      '[role="radiogroup"], [role="menu"], [role="listbox"], [data-testid*="audio" i], section, div'
    ));

    for (const container of candidates) {
      const label = `${container.getAttribute('aria-label') || ''} ${container.getAttribute('data-testid') || ''}`;
      if (/[aá]udio/i.test(label) && !/(legenda|subtitle|caption|text)/i.test(label) && !containsSubtitlesHeading(container)) {
        const items = container.querySelectorAll('button, [role="radio"], [role="menuitemradio"], [role="option"], li');
        if (items.length > 0) {
          return container;
        }
      }
    }

    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, p, span, div'));
    for (const heading of headings) {
      if (heading.children.length > 2) {
        continue;
      }

      const text = (heading.textContent || '').trim();
      if (!/^[aá]udio$/i.test(text)) {
        continue;
      }

      const sibling = heading.nextElementSibling;
      if (sibling && !containsSubtitlesHeading(sibling)) {
        const siblingItems = sibling.querySelectorAll('button, [role="radio"], [role="menuitemradio"], [role="option"], li');
        if (siblingItems.length > 0) {
          return sibling;
        }
      }

      let ancestor = heading.parentElement;
      for (let depth = 0; depth < 3 && ancestor && ancestor !== document.body; depth += 1) {
        if (!containsSubtitlesHeading(ancestor)) {
          const items = ancestor.querySelectorAll('button, [role="radio"], [role="menuitemradio"], [role="option"], li');
          if (items.length > 0) {
            return ancestor;
          }
        }
        ancestor = ancestor.parentElement;
      }
    }

    return null;
  }

  function releaseTemporaryAudioMute(video) {
    if (!isTemporarilyMutedForAudioSwitch) {
      return;
    }

    isTemporarilyMutedForAudioSwitch = false;
    applyVolumeToVideo(video || activeVideo);
  }

  function trySelectPortugueseViaMenu(video, currentUrl) {
    if (isCheckingAudioMenu) {
      return;
    }

    const audioButton = document.querySelector(
      'button[data-testid*="audio" i], button[data-testid*="subtitle" i], button[data-testid*="caption" i], button[aria-label*="Áudio" i], button[aria-label*="Audio" i], button[aria-label*="Legenda" i], button[aria-label*="Subtitle" i]'
    );

    if (!audioButton) {
      if (audioAttemptCount < 3) {
        window.setTimeout(() => ensurePortugueseAudio(video), 700);
      } else {
        releaseTemporaryAudioMute(video);
        sendAudioLog('Botao de audio/legendas nao encontrado no DOM (mantendo Accept-Language pt-BR).');
      }
      return;
    }

    isCheckingAudioMenu = true;
    // Silencia brevemente durante a troca inicial para evitar trecho em ingles no comeco do episodio
    isTemporarilyMutedForAudioSwitch = true;
    applyVolumeToVideo(video);
    window.setTimeout(() => releaseTemporaryAudioMute(video), 1500);
    audioButton.click();

    let pollCount = 0;
    const maxMenuPolls = 4;

    const inspectMenu = () => {
      pollCount += 1;
      const audioContainer = findAudioMenuContainer();

      if (!audioContainer && pollCount < maxMenuPolls) {
        window.setTimeout(inspectMenu, 140);
        return;
      }

      let didConfirmPortuguese = false;
      try {
        if (!audioContainer) {
          sendAudioLog('Secao de audio nao identificada com seguranca no menu; fechando sem alterar legendas.');
        } else {
          const rawOptions = Array.from(audioContainer.querySelectorAll(
            'button, [role="radio"], [role="menuitemradio"], [role="option"], li'
          ));

          const portugueseOptions = rawOptions.filter((option) => isPortugueseLabel(option.textContent || option.getAttribute('aria-label')));
          const preferredOption =
            portugueseOptions.find((option) => /(brasil|brazil|pt-?br)/i.test(option.textContent || '') && !isAudioDescriptionLabel(option.textContent)) ||
            portugueseOptions.find((option) => !isAudioDescriptionLabel(option.textContent)) ||
            portugueseOptions[0];

          if (!preferredOption) {
            audioConfirmedUrl = currentUrl;
            sendAudioLog('Nenhuma faixa em Portugues encontrada no menu de audio deste episodio.');
          } else if (isOptionSelected(preferredOption)) {
            audioConfirmedUrl = currentUrl;
            didConfirmPortuguese = true;
            sendAudioLog(`Audio ja esta selecionado em "${(preferredOption.textContent || '').trim()}".`);
          } else {
            preferredOption.click();
            audioConfirmedUrl = currentUrl;
            didConfirmPortuguese = true;
            sendAudioLog(`Faixa de audio alterada automaticamente para "${(preferredOption.textContent || '').trim()}".`);
          }
        }
      } finally {
        window.setTimeout(() => {
          const dialogContainer = document.querySelector('[role="dialog"], [role="menu"]');
          const scopedCloseButton = dialogContainer && dialogContainer.querySelector(
            'button[aria-label*="Fechar" i], button[aria-label*="Close" i]'
          );

          if (scopedCloseButton) {
            scopedCloseButton.click();
          } else if (findAudioMenuContainer()) {
            audioButton.click();
          }

          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
          hideHboCaptionNotices();

          if (video && video.paused) {
            video.play().catch(() => {});
          }

          window.setTimeout(() => {
            releaseTemporaryAudioMute(video);
          }, didConfirmPortuguese ? 180 : 40);

          isCheckingAudioMenu = false;

          if (!didConfirmPortuguese && audioConfirmedUrl !== currentUrl && audioAttemptCount < 3) {
            window.setTimeout(() => ensurePortugueseAudio(video), 900);
          }
        }, 120);
      }
    };

    window.setTimeout(inspectMenu, 160);
  }

  function ensurePortugueseAudio(video) {
    if (!video || !isWatchPage()) {
      return;
    }

    const currentUrl = window.location.href;
    if (audioConfirmedUrl === currentUrl || isCheckingAudioMenu) {
      return;
    }

    if (!Number.isFinite(video.duration) || video.duration < 60 || video.duration >= 36000 || video.readyState < 1) {
      return;
    }

    audioAttemptCount += 1;

    if (video.audioTracks && video.audioTracks.length > 1) {
      const tracks = Array.from(video.audioTracks);
      const ptTrack =
        tracks.find((track) => /^pt-?br/i.test(track.language || '') && !isAudioDescriptionLabel(track.label)) ||
        tracks.find((track) => (/^pt/i.test(track.language || '') || isPortugueseLabel(track.label)) && !isAudioDescriptionLabel(track.label)) ||
        tracks.find((track) => /^pt/i.test(track.language || '') || isPortugueseLabel(track.label));

      if (ptTrack) {
        audioConfirmedUrl = currentUrl;
        if (ptTrack.enabled) {
          sendAudioLog(`Faixa pt-BR ja ativa via video.audioTracks (${ptTrack.language || ptTrack.label}).`);
        } else {
          for (const track of tracks) {
            track.enabled = track === ptTrack;
          }
          sendAudioLog(`Faixa alterada para pt-BR via video.audioTracks (${ptTrack.language || ptTrack.label}).`);
        }
        releaseTemporaryAudioMute(video);
        return;
      }
    }

    const shakaPlayer = video.shakaPlayer || video.player;
    if (shakaPlayer && typeof shakaPlayer.selectAudioLanguage === 'function') {
      const languages = typeof shakaPlayer.getAudioLanguages === 'function' ? shakaPlayer.getAudioLanguages() : [];
      const ptLang = languages.find((lang) => /^pt-?br$/i.test(lang)) || languages.find((lang) => /^pt/i.test(lang));
      if (ptLang) {
        audioConfirmedUrl = currentUrl;
        shakaPlayer.selectAudioLanguage(ptLang);
        releaseTemporaryAudioMute(video);
        sendAudioLog(`Faixa alterada via player API para "${ptLang}".`);
        return;
      }
    }

    trySelectPortugueseViaMenu(video, currentUrl);
  }

  function sendVideoLog(reason, video) {
    const targetVideo = video || activeVideo;
    const errorInfo = targetVideo && targetVideo.error
      ? { code: targetVideo.error.code, message: targetVideo.error.message || '' }
      : null;

    const snapshot = {
      reason,
      url: window.location.href,
      readyState: targetVideo ? targetVideo.readyState : -1,
      currentTime: targetVideo && Number.isFinite(targetVideo.currentTime) ? Number(targetVideo.currentTime.toFixed(2)) : 0,
      duration: targetVideo && Number.isFinite(targetVideo.duration) ? Number(targetVideo.duration.toFixed(2)) : null,
      paused: targetVideo ? targetVideo.paused : null,
      videoWidth: targetVideo ? targetVideo.videoWidth : 0,
      videoHeight: targetVideo ? targetVideo.videoHeight : 0,
      error: errorInfo,
      cleanMode: Boolean(document.documentElement && document.documentElement.classList.contains(cleanModeClass))
    };

    ipcRenderer.send('player:video-log', snapshot);
  }

  function ensureCleanStyleInjected() {
    if (!document.head) {
      return;
    }

    if (!document.getElementById(cleanStyleId)) {
      const styleElement = document.createElement('style');
      styleElement.id = cleanStyleId;
      styleElement.textContent = cleanPlayerCss;
      document.head.appendChild(styleElement);
    }
  }

  function hideHboCaptionNotices() {
    if (!isCleanUiEnabled || !isWatchPage() || !document.body) {
      return;
    }

    const noticePattern = /(personalizar\s+as\s+legendas|closed\s*captions?\s+em\s+configura|customize\s+subtitles|closed\s*captions?\s+in\s+settings)/i;
    const candidates = document.querySelectorAll('p, span, div, section, aside');

    for (const node of candidates) {
      if (node.classList.contains('cnTvHiddenNotice') || node.querySelector('video')) {
        continue;
      }

      if (node.children.length > 6) {
        continue;
      }

      const text = node.textContent || '';
      if (text.length > 260 || !noticePattern.test(text)) {
        continue;
      }

      let targetBox = node;
      let parent = node.parentElement;
      for (let depth = 0; depth < 4 && parent && parent !== document.body; depth += 1) {
        if (parent.querySelector('video')) {
          break;
        }
        const parentTextLen = (parent.textContent || '').length;
        if (parentTextLen <= 420) {
          targetBox = parent;
        }
        parent = parent.parentElement;
      }

      if (!targetBox.querySelector('video')) {
        targetBox.classList.add('cnTvHiddenNotice');
      }
    }
  }

  function syncCleanPlayerMode() {
    if (!document.documentElement) {
      return;
    }

    ensureCleanStyleInjected();

    // Ativa limpeza somente quando ha video renderizando frames na tela de watch
    const shouldActivateCleanMode = isCleanUiEnabled && isWatchPage() && hasRenderableVideo();
    const wasActive = document.documentElement.classList.contains(cleanModeClass);

    if (wasActive !== shouldActivateCleanMode) {
      document.documentElement.classList.toggle(cleanModeClass, shouldActivateCleanMode);
      sendVideoLog(shouldActivateCleanMode ? 'cleanModeOn' : 'cleanModeOff', activeVideo);
    }

    if (shouldActivateCleanMode) {
      hideHboCaptionNotices();
    }
  }

  function getUpNextTimingConfig() {
    const config = (activeTarget && activeTarget.overlayConfig) || {};
    const triggerSeconds = Number.isFinite(config.upNextTriggerSeconds) ? config.upNextTriggerSeconds : 35;
    const hideBeforeEndSeconds = Number.isFinite(config.upNextHideBeforeEndSeconds) ? config.upNextHideBeforeEndSeconds : 5;
    const minEpisodeDurationSeconds = Math.max(60, triggerSeconds + hideBeforeEndSeconds + 10);

    return {
      triggerSeconds,
      hideBeforeEndSeconds,
      minEpisodeDurationSeconds
    };
  }

  function computeLiveOffsetSeconds(target) {
    if (!target || !target.shouldAutoSeek) {
      return 0;
    }

    const baseOffset = Number(target.offsetSeconds) || 0;
    if (target.startFromBeginning || baseOffset <= 0) {
      return 0;
    }

    const tunedAt = Number(target.tunedAt) || Date.now();
    const driftSeconds = Math.max(0, Math.floor((Date.now() - tunedAt) / 1000));
    return baseOffset + driftSeconds;
  }

  function notifyEpisodeWatched(video, reason) {
    if (hasMarkedWatched || !isWatchPage()) {
      return;
    }

    hasMarkedWatched = true;
    const currentTime = video && Number.isFinite(video.currentTime) ? Math.max(0, video.currentTime) : 0;
    const duration = video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 1;

    ipcRenderer.send('player:episode-watched', {
      episodeId: activeTarget && activeTarget.episode ? activeTarget.episode.id : null,
      dateSeed: activeTarget ? activeTarget.dateSeed : null,
      url: window.location.href,
      reason,
      currentTime,
      duration,
      progressRatio
    });
  }

  function notifyEpisodeEnded(video) {
    if (hasNotifiedEnd || !activeTarget || !activeTarget.episode) {
      return;
    }

    notifyEpisodeWatched(video, 'ended');
    hasNotifiedEnd = true;
    sendVideoLog('episodeEnded', video);
    ipcRenderer.send('player:episode-ended', {
      episodeId: activeTarget.episode.id,
      slotIndex: activeTarget.slotIndex,
      dateSeed: activeTarget.dateSeed,
      currentTime: video ? video.currentTime : 0,
      duration: video ? video.duration : 0
    });
  }

  function applyOffsetSeek(video) {
    if (!video || !activeTarget || !activeTarget.shouldAutoSeek || hasAppliedSeek) {
      return;
    }

    const { minEpisodeDurationSeconds } = getUpNextTimingConfig();
    if (video.readyState < 1 || !Number.isFinite(video.duration) || video.duration < minEpisodeDurationSeconds || video.duration >= 36000) {
      return;
    }

    const targetOffset = computeLiveOffsetSeconds(activeTarget);

    if (targetOffset >= video.duration - 1.5) {
      hasAppliedSeek = true;
      notifyEpisodeEnded(video);
      return;
    }

    hasAppliedSeek = true;
    seekAppliedAt = Date.now();
    video.currentTime = targetOffset;
    video.play().catch(() => {});
    sendVideoLog(`seekApplied(${targetOffset}s)`, video);

    // Reaplica se a Max restaurar o progresso salvo logo apos carregar o player
    const verifySeekPosition = () => {
      if (video !== activeVideo || !activeTarget || !activeTarget.shouldAutoSeek) {
        return;
      }

      const expectedOffset = computeLiveOffsetSeconds(activeTarget);
      if (Number.isFinite(video.duration) && expectedOffset < video.duration - 2 && Math.abs(video.currentTime - expectedOffset) > 4) {
        video.currentTime = expectedOffset;
        video.play().catch(() => {});
        sendVideoLog(`seekReapplied(${expectedOffset}s)`, video);
      }
    };

    window.setTimeout(() => {
      if (hasVerifiedSeek) {
        return;
      }
      hasVerifiedSeek = true;
      verifySeekPosition();
    }, 1500);

    window.setTimeout(verifySeekPosition, 3200);
  }

  function monitorPlaybackProgress(video) {
    if (!video || !Number.isFinite(video.duration) || video.duration <= 15 || video.duration >= 36000) {
      return;
    }

    syncCleanPlayerMode();

    const currentTime = Math.max(0, video.currentTime);
    const duration = video.duration;
    if (duration > maxObservedDuration) {
      maxObservedDuration = duration;
    }

    const remainingSeconds = Math.max(0, duration - currentTime);
    const nowTimestamp = Date.now();

    if (nowTimestamp - lastTimeSyncSentAt >= 500) {
      lastTimeSyncSentAt = nowTimestamp;
      ipcRenderer.send('player:time-update', {
        episodeId: activeTarget && activeTarget.episode ? activeTarget.episode.id : null,
        isWatchPage: isWatchPage(),
        currentTime,
        duration,
        remainingSeconds
      });
    }

    if (nowTimestamp - lastDiagnosticLogAt >= 15000) {
      lastDiagnosticLogAt = nowTimestamp;
      sendVideoLog('heartbeat', video);
    }

    if (!activeTarget || !activeTarget.episode || !isWatchPage()) {
      return;
    }

    const { triggerSeconds, hideBeforeEndSeconds, minEpisodeDurationSeconds } = getUpNextTimingConfig();

    // Ignora quedas temporarias de duration (ex: rebuffer de troca de faixa de audio no MSE)
    const isStableFullDuration = maxObservedDuration === 0 || duration >= maxObservedDuration * 0.9;
    const isMainEpisodePlaying = (
      duration >= minEpisodeDurationSeconds &&
      isStableFullDuration &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      !video.paused &&
      (!activeTarget.shouldAutoSeek || hasAppliedSeek)
    );

    if (!isMainEpisodePlaying) {
      return;
    }

    // Aguarda estabilizacao apos seek inicial para nao marcar episodio por progresso salvo antigo da Max
    const isSeekSettled = !activeTarget.shouldAutoSeek || (seekAppliedAt > 0 && (Date.now() - seekAppliedAt) >= 4000);
    if (isSeekSettled && !hasMarkedWatched) {
      const progressRatio = currentTime / duration;
      if (remainingSeconds < 15) {
        notifyEpisodeWatched(video, 'nearEnd');
      } else if (progressRatio >= 0.8) {
        notifyEpisodeWatched(video, 'watched80Percent');
      }
    }

    if (!hasTriggeredUpNext && remainingSeconds <= triggerSeconds && remainingSeconds > hideBeforeEndSeconds) {
      hasTriggeredUpNext = true;
      hasHiddenUpNext = false;
      sendVideoLog(`upNextTriggered(${Math.ceil(remainingSeconds)}s)`, video);
      ipcRenderer.send('player:up-next-warning', {
        episodeId: activeTarget.episode.id,
        currentTime,
        duration,
        remainingSeconds
      });
    }

    if (hasTriggeredUpNext && !hasHiddenUpNext && remainingSeconds <= hideBeforeEndSeconds) {
      hasHiddenUpNext = true;
      ipcRenderer.send('player:up-next-clear', {
        episodeId: activeTarget.episode.id
      });
    }

    if (activeTarget.shouldAutoSeek && remainingSeconds < 1) {
      notifyEpisodeEnded(video);
    }
  }

  function handleUrlChangeCheck() {
    const currentUrl = window.location.href;
    if (currentUrl === lastObservedUrl) {
      return;
    }

    lastObservedUrl = currentUrl;
    lastReportedWatchKey = '';
    hasMarkedWatched = false;
    seekAppliedAt = 0;
    hasTriggeredUpNext = false;
    hasHiddenUpNext = false;
    maxObservedDuration = 0;

    if (isWatchPage()) {
      audioConfirmedUrl = '';
      audioAttemptCount = 0;
      releaseTemporaryAudioMute(activeVideo);
      reportWatchState('spaNavigate', activeVideo, true);
      window.setTimeout(() => reportWatchState('spaNavigateDelayed', activeVideo, false), 1800);
    } else {
      audioConfirmedUrl = '';
      audioAttemptCount = 0;
      releaseTemporaryAudioMute(activeVideo);
    }
  }

  function attachVideoListeners(video) {
    if (!video || video === activeVideo) {
      return;
    }

    activeVideo = video;
    hasAppliedSeek = false;
    hasVerifiedSeek = false;
    hasMarkedWatched = false;
    seekAppliedAt = 0;
    lastDiagnosticLogAt = Date.now();

    applyVolumeToVideo(video);
    sendVideoLog('attached', video);

    const handleMetadataReady = () => {
      applyVolumeToVideo(video);
      syncCleanPlayerMode();
      applyOffsetSeek(video);
      monitorPlaybackProgress(video);
      sendVideoLog('loadedmetadata', video);
      if (isWatchPage() && Number.isFinite(video.duration) && video.duration >= 60 && video.duration < 36000) {
        reportWatchState('loadedmetadata', video, true);
        ensurePortugueseAudio(video);
      }
    };

    const handlePlaying = () => {
      applyVolumeToVideo(video);
      syncCleanPlayerMode();
      applyOffsetSeek(video);
      sendVideoLog('playing', video);
      if (isWatchPage() && Number.isFinite(video.duration) && video.duration >= 60 && video.duration < 36000) {
        reportWatchState('playing', video, true);
        ensurePortugueseAudio(video);
        if (!hasSignaledVideoReady && video.readyState >= 3 && video.videoWidth > 0) {
          hasSignaledVideoReady = true;
          ipcRenderer.send('player:ready-for-reveal');
        }
        if (video.duration >= 120 && video.duration <= 14400 && reportedDurationUrl !== window.location.href) {
          reportedDurationUrl = window.location.href;
          ipcRenderer.send('player:duration-detected', {
            url: window.location.href,
            duration: video.duration
          });
        }
        window.setTimeout(() => reportWatchState('playingMetadataSync', video, false), 1500);
      }
    };

    const handlePause = () => {
      sendVideoLog('pause', video);
    };

    const handleError = () => {
      syncCleanPlayerMode();
      sendVideoLog('error', video);
    };

    const handleTimeUpdate = () => {
      if (!hasAppliedSeek && video.readyState >= 1) {
        applyOffsetSeek(video);
      }

      monitorPlaybackProgress(video);
    };

    const handleEnded = () => {
      const { minEpisodeDurationSeconds } = getUpNextTimingConfig();
      const isMainEpisode = Number.isFinite(video.duration) && video.duration >= minEpisodeDurationSeconds && video.duration < 36000;
      if (isWatchPage() && isMainEpisode) {
        notifyEpisodeWatched(video, 'ended');
      }
      if (activeTarget && activeTarget.shouldAutoSeek && isWatchPage() && isMainEpisode) {
        notifyEpisodeEnded(video);
      } else {
        sendVideoLog('endedIgnoredShortOrBrowse', video);
      }
    };

    video.addEventListener('loadedmetadata', handleMetadataReady);
    video.addEventListener('loadeddata', () => syncCleanPlayerMode());
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('pause', handlePause);
    video.addEventListener('error', handleError);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('ended', handleEnded);

    if (video.readyState >= 1) {
      handleMetadataReady();
    }
  }

  function scanForVideoElement() {
    handleUrlChangeCheck();

    if (activeVideo && !activeVideo.isConnected) {
      activeVideo = null;
      hasAppliedSeek = false;
      hasVerifiedSeek = false;
    }

    const videos = document.querySelectorAll('video');
    if (videos.length === 0) {
      syncCleanPlayerMode();
      return;
    }

    const primaryVideo = Array.from(videos).find((el) => el.readyState >= 1 || el.src || el.currentSrc) || videos[0];
    if (primaryVideo && primaryVideo !== activeVideo) {
      attachVideoListeners(primaryVideo);
    } else if (activeVideo && !hasAppliedSeek && activeVideo.readyState >= 1) {
      applyOffsetSeek(activeVideo);
    }

    syncCleanPlayerMode();
  }

  function startVideoDetection() {
    syncCleanPlayerMode();

    if (!observer && document.documentElement) {
      observer = new MutationObserver(() => {
        scanForVideoElement();
      });

      observer.observe(document.documentElement, {
        childList: true,
        subtree: true
      });
    }

    if (!pollIntervalId) {
      pollIntervalId = window.setInterval(scanForVideoElement, 500);
    }

    scanForVideoElement();
  }

  function applyTarget(target) {
    activeTarget = target;
    hasAppliedSeek = false;
    hasVerifiedSeek = false;
    hasNotifiedEnd = false;
    hasMarkedWatched = false;
    seekAppliedAt = 0;
    hasTriggeredUpNext = false;
    hasHiddenUpNext = false;
    maxObservedDuration = 0;
    lastTimeSyncSentAt = 0;
    scanForVideoElement();
  }

  function toCamelCaseKey(text) {
    const words = String(text || '')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (words.length === 0) {
      return 'serieMax';
    }

    return words
      .map((word, index) => {
        const lower = word.toLowerCase();
        return index === 0 ? lower : `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
      })
      .join('');
  }

  function normalizeExtractedUrl(href) {
    try {
      const parsed = new URL(href, window.location.origin);
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    } catch (_error) {
      return null;
    }
  }

  function parseCardDurationSeconds(text) {
    const defaultDurationSeconds = 660;
    if (!text) {
      return defaultDurationSeconds;
    }

    const hoursMinutesMatch = text.match(/(\d+)\s*h(?:oras?)?\s*(\d+)?\s*m(?:in)?/i);
    if (hoursMinutesMatch) {
      const hours = Number(hoursMinutesMatch[1]) || 0;
      const minutes = Number(hoursMinutesMatch[2]) || 0;
      const total = (hours * 3600) + (minutes * 60);
      if (total > 0) {
        return total;
      }
    }

    const minutesOnlyMatch = text.match(/(\d+)\s*(?:min(?:utos?)?|m)\b/i);
    if (minutesOnlyMatch) {
      const minutes = Number(minutesOnlyMatch[1]);
      if (minutes > 0 && minutes <= 240) {
        return minutes * 60;
      }
    }

    const clockMatch = text.match(/\b(\d{1,2}):(\d{2})\b/);
    if (clockMatch) {
      const minutes = Number(clockMatch[1]);
      const seconds = Number(clockMatch[2]);
      const total = (minutes * 60) + seconds;
      if (total > 0) {
        return total;
      }
    }

    return defaultDurationSeconds;
  }

  function extractShowTitleFromSeasonPage() {
    const heading = document.querySelector('h1');
    const headingTitle = normalizeTitleCandidate(heading && heading.textContent);
    if (headingTitle) {
      return headingTitle;
    }

    const heroLogo = document.querySelector('img[data-testid*="logo" i], img[class*="Logo"], [data-testid*="hero" i] img[alt], header img[alt]');
    const logoTitle = normalizeTitleCandidate(heroLogo && heroLogo.alt);
    if (logoTitle) {
      return logoTitle;
    }

    const ogTitle = document.querySelector('meta[property="og:title"]');
    const metaTitle = normalizeTitleCandidate((ogTitle && ogTitle.content) || document.title);
    return metaTitle || 'Serie Max';
  }

  function cleanExtractedEpisodeTitle(rawText, fallbackIndex) {
    if (!rawText) {
      return `Episodio ${fallbackIndex}`;
    }

    const lines = String(rawText)
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => {
        if (!line) {
          return false;
        }
        if (/^(assistir|continuar|watch|resume|reproduzir|play)$/i.test(line)) {
          return false;
        }
        if (/^\d+\s*(min|m|h)\b/i.test(line)) {
          return false;
        }
        return true;
      });

    const candidate = lines.find((line) => /\b(e|ep\.?|epis[oó]dio)\s*\d+/i.test(line)) || lines[0] || '';
    const cleaned = candidate
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(/\s*\b\d+\s*(?:min(?:utos?)?|m)\b.*$/i, '')
      .replace(/^(Assistir|Watch)\s+/i, '')
      .trim();

    return cleaned || `Episodio ${fallbackIndex}`;
  }

  function extractRenderedSeasonEpisodes() {
    const allAnchors = Array.from(document.querySelectorAll('a[href*="/video/watch/"], a[href*="/watch/"]'));
    const cardAnchors = allAnchors.filter((anchor) => {
      const isHeroCta = Boolean(anchor.closest('[data-testid*="hero" i], [data-testid*="cta" i]')) &&
        !anchor.closest('li, [role="listitem"], [data-testid*="episode" i], [data-testid*="tile" i]');
      return !isHeroCta;
    });

    const sourceAnchors = cardAnchors.length > 0 ? cardAnchors : allAnchors;
    const showTitle = extractShowTitleFromSeasonPage();
    const blockKey = toCamelCaseKey(showTitle);
    const episodesByUrl = new Map();

    for (const anchor of sourceAnchors) {
      const normalizedUrl = normalizeExtractedUrl(anchor.getAttribute('href'));
      if (!normalizedUrl) {
        continue;
      }

      const cardContainer = anchor.closest(
        'article, li, [role="listitem"], [data-testid*="episode" i], [data-testid*="tile" i], [data-testid*="card" i]'
      ) || anchor.parentElement || anchor;

      const titleNode = cardContainer.querySelector(
        '[data-testid*="title" i], h2, h3, h4, [class*="Title"], [class*="EpisodeName"]'
      );

      const ariaLabel = anchor.getAttribute('aria-label') || '';
      const fullCardText = cardContainer.innerText || cardContainer.textContent || ariaLabel;
      const rawTitleText = (titleNode && titleNode.textContent) || ariaLabel || fullCardText;
      const score = titleNode ? 2 : (ariaLabel.length > 8 ? 1 : 0);

      const existing = episodesByUrl.get(normalizedUrl);
      if (!existing || score > existing.score) {
        episodesByUrl.set(normalizedUrl, {
          url: normalizedUrl,
          episodeTitle: cleanExtractedEpisodeTitle(rawTitleText, episodesByUrl.size + 1),
          durationSeconds: parseCardDurationSeconds(fullCardText),
          score
        });
      }
    }

    const episodes = Array.from(episodesByUrl.values()).map((item, index) => ({
      id: `${blockKey}-${String(index + 1).padStart(2, '0')}`,
      showTitle,
      episodeTitle: item.episodeTitle,
      url: item.url,
      durationSeconds: item.durationSeconds
    }));

    return {
      blockKey,
      showTitle,
      episodes
    };
  }

  ipcRenderer.on('player:set-target', (_event, target) => {
    applyTarget(target);
  });

  function checkLoggedInHomeStatus() {
    let attempts = 0;
    const maxAttempts = 10;

    const runCheck = () => {
      attempts += 1;
      const hasLoggedInNav = Boolean(
        document.querySelector('a[href*="/search"], a[href*="/my-stuff"], a[href*="/video/watch/"], [data-testid*="profile-avatar" i], [data-testid*="nav-search" i]')
      );
      const hasLoggedOutCta = Boolean(
        document.querySelector('a[href*="/login"], a[href*="auth."], button[data-testid*="sign-in" i]')
      );

      if (hasLoggedInNav && !hasLoggedOutCta) {
        ipcRenderer.send('player:home-auth-status', { isLoggedIn: true });
        return;
      }

      if (attempts < maxAttempts) {
        window.setTimeout(runCheck, 500);
      }
    };

    window.setTimeout(runCheck, 600);
  }

  ipcRenderer.on('player:check-home-auth', () => {
    checkLoggedInHomeStatus();
  });

  ipcRenderer.on('player:extract-episodes', () => {
    const extracted = extractRenderedSeasonEpisodes();
    ipcRenderer.send('catalog:save-extracted', extracted);
  });

  ipcRenderer.on('player:set-volume', (_event, data) => {
    if (!data) {
      return;
    }

    desiredVolume = Math.min(1, Math.max(0, Number(data.volume) || 0));
    desiredMuted = Boolean(data.muted);
    applyVolumeToVideo(activeVideo);
  });

  ipcRenderer.on('player:url-changed', () => {
    handleUrlChangeCheck();
  });

  ipcRenderer.on('player:toggle-clean-ui', () => {
    isCleanUiEnabled = !isCleanUiEnabled;
    syncCleanPlayerMode();
    sendVideoLog(`cleanUiManualToggle(${isCleanUiEnabled})`, activeVideo);
  });

  window.addEventListener('popstate', handleUrlChangeCheck);

  window.addEventListener('keydown', (event) => {
    if (isEditableTarget(event.target) || event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }

    const key = event.key.toLowerCase();
    if (key === 'tab' || key === 'g') {
      if (key === 'tab') {
        event.preventDefault();
      }
      ipcRenderer.send('overlay:toggle-banner');
      return;
    }

    if (!isWatchPage()) {
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopImmediatePropagation();
      ipcRenderer.send('volume:adjust', { delta: volumeStep });
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopImmediatePropagation();
      ipcRenderer.send('volume:adjust', { delta: -volumeStep });
      return;
    }

    if (key === 'm') {
      event.preventDefault();
      event.stopImmediatePropagation();
      ipcRenderer.send('volume:toggle-mute');
    }
  }, true);

  window.addEventListener('wheel', (event) => {
    if (!isWatchPage() || !isCleanUiEnabled || !hasRenderableVideo() || isEditableTarget(event.target)) {
      return;
    }

    if (Math.abs(event.deltaY) < 4) {
      return;
    }

    event.preventDefault();
    const delta = event.deltaY < 0 ? volumeStep : -volumeStep;
    ipcRenderer.send('volume:adjust', { delta });
  }, { passive: false, capture: true });

  window.addEventListener('DOMContentLoaded', () => {
    startVideoDetection();

    ipcRenderer.invoke('player:get-volume')
      .then((state) => {
        if (state) {
          desiredVolume = Math.min(1, Math.max(0, Number(state.volume) || 0));
          desiredMuted = Boolean(state.muted);
          applyVolumeToVideo(activeVideo);
        }
      })
      .catch(() => {});

    ipcRenderer.invoke('player:get-target')
      .then((target) => {
        if (target) {
          applyTarget(target);
        }
      })
      .catch(() => {});
  });
}
