const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, WebContentsView, components, ipcMain, session } = require('electron');
const {
  defaultOverlayConfig,
  formatLocalDateSeed,
  normalizeWatchUrl,
  getPlaceholderReason,
  isPlaceholderUrl,
  loadProgramming,
  recordEpisodeInHistory,
  markEpisodeWatchedToday,
  findEpisodeByUrl,
  getCurrentProgram,
  getNextProgram,
  mergeEpisodesIntoCatalog,
  updateEpisodeDuration,
  formatTime
} = require('./scheduler');

const maxHomeUrl = 'https://play.max.com';
const sessionPartition = 'persist:max';
const preferredAcceptLanguage = 'pt-BR,pt;q=0.9';
const isPackagedApp = app.isPackaged;
const userDataPath = isPackagedApp ? app.getPath('userData') : path.join(__dirname, 'userData');
const preferencesPath = path.join(userDataPath, 'preferences.json');
const historyPath = path.join(userDataPath, 'history.json');
const appIconPath = path.join(__dirname, 'build', 'icon.ico');

if (!isPackagedApp) {
  app.setPath('userData', userDataPath);
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('lang', 'pt-BR');
app.commandLine.appendSwitch('accept-lang', 'pt-BR,pt');

function getWritableCatalogPath() {
  if (!isPackagedApp) {
    return path.join(__dirname, 'catalog.json');
  }

  // Em builds empacotados (app.asar e somente leitura), copia o catalog.json para userData na primeira abertura
  const userCatalogPath = path.join(userDataPath, 'catalog.json');
  if (!fs.existsSync(userCatalogPath)) {
    const bundledCatalogPath = path.join(__dirname, 'catalog.json');
    if (fs.existsSync(bundledCatalogPath)) {
      fs.mkdirSync(userDataPath, { recursive: true });
      fs.copyFileSync(bundledCatalogPath, userCatalogPath);
    }
  }
  return userCatalogPath;
}

function getScheduleOptions() {
  return {
    catalogPath: getWritableCatalogPath(),
    historyPath
  };
}

let mainWindow = null;
let splashView = null;
let playerView = null;
let overlayWindow = null;
let currentProgram = null;
let manualMediaOverride = null;
let tunedAtTimestamp = Date.now();
let isTransitioningEpisode = false;
let fallbackClockIntervalId = null;
let scheduledWatchUrl = null;
let pendingPostAuthResume = false;
let didVisitAuthOrProfile = false;
let coldStartRetryCount = 0;
let postAuthResumeTimerId = null;
let lastLoggedNavigationUrl = '';
let lastAnnouncedWatchUrl = '';
let savePreferencesTimerId = null;
let isSkipConfirmOpen = false;
let splashShownAt = 0;
let isSplashActive = false;
let isSplashDismissScheduled = false;
let splashHideTimerId = null;
let splashSafetyTimerId = null;
let playerBootTimerId = null;
let latestSplashInfo = {
  blockName: 'WIDEVINE CDM',
  statusText: 'INICIALIZANDO...'
};

const minSplashVisibleMs = 3100;
const maxSplashTimeoutMs = 12000;
const splashHeroHeadStartMs = 1350;

let volumeState = {
  volume: 0.8,
  muted: false
};

let playbackState = {
  hasLiveVideoTime: false,
  currentTime: 0,
  durationSeconds: 0,
  remainingSeconds: 0,
  lastUpdatedAt: 0
};

function clampVolume(rawValue) {
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) {
    return volumeState.volume;
  }

  return Math.round(Math.min(1, Math.max(0, numeric)) * 100) / 100;
}

function loadPreferences() {
  try {
    if (!fs.existsSync(preferencesPath)) {
      return;
    }

    const parsed = JSON.parse(fs.readFileSync(preferencesPath, 'utf8'));
    volumeState = {
      volume: clampVolume(parsed.volume),
      muted: Boolean(parsed.muted)
    };
  } catch (_error) {
    volumeState = { volume: 0.8, muted: false };
  }
}

function scheduleSavePreferences() {
  if (savePreferencesTimerId) {
    clearTimeout(savePreferencesTimerId);
  }

  savePreferencesTimerId = setTimeout(() => {
    savePreferencesTimerId = null;
    try {
      fs.mkdirSync(userDataPath, { recursive: true });
      fs.writeFileSync(preferencesPath, JSON.stringify(volumeState, null, 2), 'utf8');
    } catch (error) {
      console.warn('[Volume] Falha ao salvar preferences.json:', error.message);
    }
  }, 200);
}

function broadcastVolumeState(showOsd = true) {
  if (playerView && !playerView.webContents.isDestroyed()) {
    playerView.webContents.send('player:set-volume', {
      volume: volumeState.volume,
      muted: volumeState.muted
    });
  }

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('overlay:volume-update', {
      volume: volumeState.volume,
      muted: volumeState.muted,
      showOsd: Boolean(showOsd)
    });
  }
}

function updateVolumeState(nextVolume, nextMuted, showOsd = true) {
  volumeState = {
    volume: clampVolume(nextVolume),
    muted: Boolean(nextMuted)
  };

  scheduleSavePreferences();
  broadcastVolumeState(showOsd);
}

function buildCleanUserAgent(rawUserAgent) {
  // Remove o token Electron/x.y.z para evitar bloqueios de navegador nao suportado na Max
  return rawUserAgent
    .replace(/\sElectron\/[^\s]+/g, '')
    .replace(/\smax-cartoon-tv\/[^\s]+/g, '');
}

function isWatchUrl(url) {
  if (typeof url !== 'string') {
    return false;
  }

  try {
    const pathname = new URL(url).pathname.toLowerCase();
    return pathname.includes('/video/watch') || pathname.includes('/player') || pathname.includes('/watch');
  } catch (_error) {
    return false;
  }
}

function isAuthOrProfileUrl(url) {
  if (typeof url !== 'string') {
    return false;
  }

  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    return (
      hostname.startsWith('auth.') ||
      hostname.includes('.auth.') ||
      hostname.includes('login.') ||
      hostname.includes('signin.') ||
      pathname.includes('/login') ||
      pathname.includes('/sign-in') ||
      pathname.includes('/signin') ||
      pathname.includes('/auth') ||
      pathname.includes('/profile') ||
      pathname.includes('/who-is-watching') ||
      pathname.includes('/select-profile')
    );
  } catch (_error) {
    return false;
  }
}

function isMaxHomeUrl(url) {
  if (typeof url !== 'string') {
    return false;
  }

  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.toLowerCase();
    const isMaxHost = parsed.hostname.includes('max.com') || parsed.hostname.includes('hbomax.com');
    return isMaxHost && (pathname === '/' || pathname === '/home');
  } catch (_error) {
    return false;
  }
}

function getOverlayConfig() {
  return (currentProgram && currentProgram.overlayConfig) || defaultOverlayConfig;
}

function getActiveMediaInfo() {
  if (manualMediaOverride) {
    return {
      showTitle: manualMediaOverride.showTitle,
      episodeTitle: manualMediaOverride.episodeTitle,
      durationSeconds: manualMediaOverride.durationSeconds || (currentProgram ? currentProgram.current.durationSeconds : 660)
    };
  }

  if (currentProgram) {
    return {
      showTitle: currentProgram.current.showTitle,
      episodeTitle: currentProgram.current.episodeTitle,
      durationSeconds: currentProgram.current.durationSeconds
    };
  }

  return {
    showTitle: 'Cartoon TV',
    episodeTitle: '',
    durationSeconds: 660
  };
}

function getResolvedTiming() {
  const isVideoStateFresh = playbackState.hasLiveVideoTime && (Date.now() - playbackState.lastUpdatedAt) < 4000;
  if (isVideoStateFresh && playbackState.durationSeconds > 0) {
    return {
      currentTime: playbackState.currentTime,
      durationSeconds: playbackState.durationSeconds,
      remainingSeconds: playbackState.remainingSeconds
    };
  }

  if (manualMediaOverride) {
    return {
      currentTime: playbackState.currentTime || 0,
      durationSeconds: playbackState.durationSeconds || manualMediaOverride.durationSeconds || 660,
      remainingSeconds: playbackState.remainingSeconds || manualMediaOverride.durationSeconds || 660
    };
  }

  if (!currentProgram) {
    return {
      currentTime: 0,
      durationSeconds: 0,
      remainingSeconds: 0
    };
  }

  const durationSeconds = currentProgram.current.durationSeconds;
  const elapsedSinceTune = Math.max(0, Math.floor((Date.now() - tunedAtTimestamp) / 1000));
  const rawCurrentTime = currentProgram.offsetSeconds + elapsedSinceTune;

  if (rawCurrentTime >= durationSeconds) {
    try {
      const refreshedProgram = getCurrentProgram(new Date(), getScheduleOptions());
      currentProgram = refreshedProgram;
      tunedAtTimestamp = Date.now();
      return {
        currentTime: refreshedProgram.offsetSeconds,
        durationSeconds: refreshedProgram.current.durationSeconds,
        remainingSeconds: refreshedProgram.remainingSeconds
      };
    } catch (_error) {
      return {
        currentTime: durationSeconds,
        durationSeconds,
        remainingSeconds: 0
      };
    }
  }

  return {
    currentTime: rawCurrentTime,
    durationSeconds,
    remainingSeconds: Math.max(0, durationSeconds - rawCurrentTime)
  };
}

function buildOverlayPayload(options = {}) {
  if (!currentProgram && !manualMediaOverride) {
    return null;
  }

  const config = getOverlayConfig();
  const activeMedia = getActiveMediaInfo();
  const timing = getResolvedTiming();

  return {
    showTitle: activeMedia.showTitle,
    episodeTitle: activeMedia.episodeTitle,
    nextShowTitle: currentProgram && currentProgram.next ? currentProgram.next.showTitle : '',
    nextEpisodeTitle: currentProgram && currentProgram.next ? currentProgram.next.episodeTitle : '',
    currentTime: timing.currentTime,
    durationSeconds: timing.durationSeconds,
    remainingSeconds: timing.remainingSeconds,
    channelLabel: config.channelLabel,
    bannerDurationMs: config.bannerAutoShowMs,
    channelBadgeDurationMs: config.channelBadgeDurationMs,
    upNextDurationMs: config.upNextDurationSeconds * 1000,
    upNextHideBeforeEndSeconds: config.upNextHideBeforeEndSeconds,
    showBanner: Boolean(options.showBanner),
    showChannelBadge: Boolean(options.showChannelBadge)
  };
}

function ensureOverlayVisible() {
  if (isSplashActive || !overlayWindow || overlayWindow.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  if (mainWindow.isMinimized()) {
    return;
  }

  syncBounds();
  if (!overlayWindow.isVisible()) {
    overlayWindow.showInactive();
  }
}

function updateSplashInfo(blockName, statusText) {
  latestSplashInfo = {
    blockName: blockName || latestSplashInfo.blockName,
    statusText: statusText || latestSplashInfo.statusText
  };

  if (splashView && !splashView.webContents.isDestroyed()) {
    splashView.webContents.send('splash:update-info', latestSplashInfo);
  }
}

function finishDismissSplash() {
  if (!isSplashActive) {
    return;
  }

  isSplashActive = false;
  isSplashDismissScheduled = false;

  if (splashHideTimerId) {
    clearTimeout(splashHideTimerId);
    splashHideTimerId = null;
  }
  if (splashSafetyTimerId) {
    clearTimeout(splashSafetyTimerId);
    splashSafetyTimerId = null;
  }

  if (splashView && !splashView.webContents.isDestroyed()) {
    splashView.webContents.send('splash:hide');
  }

  const viewToClose = splashView;
  splashView = null;

  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed() && viewToClose) {
      try {
        mainWindow.contentView.removeChildView(viewToClose);
      } catch (_error) {}
    }
    if (viewToClose && !viewToClose.webContents.isDestroyed()) {
      viewToClose.webContents.close();
    }

    ensureOverlayVisible();
    broadcastVolumeState(false);
    sendOverlayUpdate({ showBanner: true, showChannelBadge: true });
  }, 260);
}

function requestDismissSplash(reason) {
  if (!isSplashActive || isSplashDismissScheduled) {
    return;
  }

  isSplashDismissScheduled = true;
  const elapsedMs = Date.now() - splashShownAt;
  const remainingMinMs = Math.max(0, minSplashVisibleMs - elapsedMs);

  console.log(`[Splash] Liberando tela inicial (${reason}) em ${remainingMinMs}ms.`);

  if (remainingMinMs === 0) {
    finishDismissSplash();
  } else {
    splashHideTimerId = setTimeout(() => {
      finishDismissSplash();
    }, remainingMinMs);
  }
}

function setOverlayInteractive(interactive) {
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    return;
  }

  // forward: true mantem click-through nas areas vazias e ainda encaminha hover para o controle de volume
  if (interactive) {
    overlayWindow.setIgnoreMouseEvents(false);
  } else {
    overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  }
}

function sendOverlayEvent(channel, payload) {
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    return;
  }

  overlayWindow.webContents.send(channel, payload);
}

function sendOverlayUpdate(options = {}) {
  ensureOverlayVisible();
  const payload = buildOverlayPayload(options);
  if (payload) {
    sendOverlayEvent('overlay:program-update', payload);
  }
}

function sendPlayerTarget() {
  if (!playerView || playerView.webContents.isDestroyed() || !currentProgram) {
    return;
  }

  const hasValidUrl = !isPlaceholderUrl(currentProgram.current.url);
  playerView.webContents.send('player:set-target', {
    episode: currentProgram.current,
    slotIndex: currentProgram.slotIndex,
    dateSeed: currentProgram.dateSeed,
    offsetSeconds: currentProgram.offsetSeconds,
    startFromBeginning: currentProgram.offsetSeconds === 0,
    tunedAt: tunedAtTimestamp,
    shouldAutoSeek: hasValidUrl,
    overlayConfig: getOverlayConfig()
  });

  playerView.webContents.send('player:set-volume', {
    volume: volumeState.volume,
    muted: volumeState.muted
  });
}

function syncBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  const contentBounds = mainWindow.getContentBounds();
  const viewRect = {
    x: 0,
    y: 0,
    width: contentBounds.width,
    height: contentBounds.height
  };

  if (playerView) {
    playerView.setBounds(viewRect);
  }

  if (splashView) {
    splashView.setBounds(viewRect);
  }

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setBounds(contentBounds);
  }
}

function startFallbackClockLoop() {
  if (fallbackClockIntervalId) {
    clearInterval(fallbackClockIntervalId);
  }

  fallbackClockIntervalId = setInterval(() => {
    if ((!currentProgram && !manualMediaOverride) || !overlayWindow || overlayWindow.isDestroyed()) {
      return;
    }

    const payload = buildOverlayPayload({ showBanner: false, showChannelBadge: false });
    if (payload) {
      sendOverlayEvent('overlay:time-sync', payload);
    }
  }, 1000);
}

function loadProgram(program, showBanner = true) {
  currentProgram = program;
  manualMediaOverride = null;
  lastAnnouncedWatchUrl = '';
  tunedAtTimestamp = Date.now();
  isTransitioningEpisode = false;
  playbackState = {
    hasLiveVideoTime: false,
    currentTime: program.offsetSeconds,
    durationSeconds: program.current.durationSeconds,
    remainingSeconds: Math.max(0, program.current.durationSeconds - program.offsetSeconds),
    lastUpdatedAt: 0
  };

  sendOverlayEvent('overlay:up-next-hide');

  const placeholderReason = getPlaceholderReason(program.current.url);
  const formattedOffset = formatTime(program.offsetSeconds);
  const formattedDuration = formatTime(program.current.durationSeconds);

  if (placeholderReason) {
    scheduledWatchUrl = null;
    pendingPostAuthResume = false;
    didVisitAuthOrProfile = false;
    updateSplashInfo('CARTOON TV', 'ABRINDO MAX...');
    requestDismissSplash('placeholderHome');
    console.warn(`[Canal] [${program.dateSeed}] Fallback para ${maxHomeUrl}: episodio "${program.current.showTitle} - ${program.current.episodeTitle}" usa URL de exemplo/invalida.`);
    console.warn(`[Canal] URL tentada: "${program.current.url}" | Motivo: ${placeholderReason}.`);
    console.warn(`[Canal] Catalogo lido: ${program.sourcePath} (${program.validEpisodeCount} URLs reais, ${program.placeholderEpisodeCount} placeholders).`);
  } else {
    scheduledWatchUrl = program.current.url;
    pendingPostAuthResume = false;
    didVisitAuthOrProfile = false;
    updateSplashInfo(program.timeBlockLabel || program.current.showTitle, 'SINTONIZANDO...');
    const startModeLabel = program.startedMidEpisode ? 'meio do episodio' : 'comeco';
    const nextTitle = program.next ? `${program.next.showTitle} - ${program.next.episodeTitle}` : '-';
    const programming = loadProgramming();
    const maxHistoryEntries = programming && Number.isFinite(programming.historyMaxEntries)
      ? programming.historyMaxEntries
      : 1500;

    recordEpisodeInHistory(program.current.id, program.dateSeed, {
      historyPath,
      maxEntries: maxHistoryEntries
    });

    console.log(
      `[Programacao] Dia: ${program.dayOfWeek || '-'} | Bloco: ${program.timeBlockKey || 'geral'} (${program.timeBlockWindow || '00:00-24:00'} - ${program.timeBlockLabel || 'Geral'}) | Data: ${program.dateSeed}`
    );
    if (program.skippedWatchedCount > 0) {
      console.log(
        `[Programacao] Episodio do horario ja assistido hoje — avancando ${program.skippedWatchedCount} slot(s) para o proximo inedito (00:00).`
      );
    }
    console.log(
      `[Programacao] Episodio: ${program.current.showTitle} - ${program.current.episodeTitle} (${program.current.id}) | offsetSeconds=${program.offsetSeconds}s (${formattedOffset} / ${formattedDuration} - ${startModeLabel}) | Proximo: ${nextTitle}`
    );
  }

  const targetUrl = placeholderReason ? maxHomeUrl : program.current.url;
  if (playerView && !playerView.webContents.isDestroyed()) {
    playerView.webContents.loadURL(targetUrl);
  }

  sendOverlayUpdate({ showBanner, showChannelBadge: true });
}

function tuneToLiveSchedule(showBanner = true) {
  try {
    const program = getCurrentProgram(new Date(), getScheduleOptions());
    loadProgram(program, showBanner);
  } catch (error) {
    scheduledWatchUrl = null;
    pendingPostAuthResume = false;
    console.error('[Canal] Erro ao calcular programacao:', error.message);
    console.warn(`[Canal] Fallback para ${maxHomeUrl} por erro no catalogo.`);
    if (playerView && !playerView.webContents.isDestroyed()) {
      playerView.webContents.loadURL(maxHomeUrl);
    }
  }
}

function openSkipConfirmPrompt() {
  ensureOverlayVisible();
  isSkipConfirmOpen = true;
  sendOverlayEvent('overlay:open-skip-confirm', {
    nextShowTitle: currentProgram && currentProgram.next ? currentProgram.next.showTitle : '',
    nextEpisodeTitle: currentProgram && currentProgram.next ? currentProgram.next.episodeTitle : ''
  });
}

function skipToNextProgram() {
  try {
    const nextProgram = currentProgram
      ? getNextProgram({
        slotIndex: currentProgram.slotIndex,
        dateSeed: currentProgram.dateSeed,
        episodeId: currentProgram.current.id
      }, new Date(), getScheduleOptions())
      : getCurrentProgram(new Date(), { ...getScheduleOptions(), forceStartFromBeginning: true });

    console.log(`[Canal] Pulo confirmado pelo usuario: ${nextProgram.current.showTitle} - ${nextProgram.current.episodeTitle}`);
    loadProgram(nextProgram, true);
  } catch (error) {
    console.error('[Canal] Erro ao pular para proxima programacao:', error.message);
  }
}

function schedulePostHomeResume(reason, delayMs) {
  if (postAuthResumeTimerId) {
    clearTimeout(postAuthResumeTimerId);
  }

  postAuthResumeTimerId = setTimeout(() => {
    postAuthResumeTimerId = null;
    if (!playerView || playerView.webContents.isDestroyed()) {
      return;
    }

    const currentUrl = playerView.webContents.getURL();
    if (!isMaxHomeUrl(currentUrl) || !scheduledWatchUrl) {
      return;
    }

    console.log(`[Canal] Retomando episodio da grade apos ${reason}: ${scheduledWatchUrl}`);
    playerView.webContents.loadURL(scheduledWatchUrl);
  }, delayMs);
}

function handleNavigationEvent(url, source) {
  if (!url) {
    return;
  }

  if (url !== lastLoggedNavigationUrl) {
    lastLoggedNavigationUrl = url;
    console.log(`[Canal] Navegacao (${source}): ${url}`);
  }

  // Se uma URL valida da grade passou por login/selecao de perfil e caiu na home, ressintoniza automaticamente
  if (scheduledWatchUrl && isAuthOrProfileUrl(url)) {
    pendingPostAuthResume = true;
    didVisitAuthOrProfile = true;
    requestDismissSplash('authRequired');
    return;
  }

  if (scheduledWatchUrl && isMaxHomeUrl(url)) {
    if (didVisitAuthOrProfile && pendingPostAuthResume) {
      pendingPostAuthResume = false;
      didVisitAuthOrProfile = false;
      schedulePostHomeResume('login/perfil', 800);
      return;
    }

    // Se a Max redirecionou um deep-link frio direto para a home, verifica se esta logado para ressintonizar uma vez
    pendingPostAuthResume = true;
    requestDismissSplash('redirectedToHome');
    if (playerView && !playerView.webContents.isDestroyed()) {
      playerView.webContents.send('player:check-home-auth');
    }
    return;
  }

  if (isWatchUrl(url)) {
    pendingPostAuthResume = false;
    didVisitAuthOrProfile = false;
    coldStartRetryCount = 0;
    if (postAuthResumeTimerId) {
      clearTimeout(postAuthResumeTimerId);
      postAuthResumeTimerId = null;
    }
    const normalizedUrl = normalizeWatchUrl(url);
    const matchesCurrentScheduled = currentProgram && normalizeWatchUrl(currentProgram.current.url) === normalizedUrl;

    if (matchesCurrentScheduled) {
      manualMediaOverride = null;
    } else {
      const catalogMatch = findEpisodeByUrl(url, getScheduleOptions());
      if (catalogMatch) {
        manualMediaOverride = {
          url: normalizedUrl,
          showTitle: catalogMatch.episode.showTitle,
          episodeTitle: catalogMatch.episode.episodeTitle,
          durationSeconds: catalogMatch.episode.durationSeconds,
          fromCatalog: true
        };
      }
    }

    ensureOverlayVisible();
    if (playerView && !playerView.webContents.isDestroyed()) {
      playerView.webContents.send('player:url-changed', { url });
    }
    return;
  }

  if (manualMediaOverride) {
    manualMediaOverride = null;
    lastAnnouncedWatchUrl = '';
    playbackState.hasLiveVideoTime = false;
    sendOverlayEvent('overlay:up-next-hide');
    sendOverlayUpdate({ showBanner: false, showChannelBadge: false });
  }
}

function togglePlayerDevTools() {
  if (!playerView || playerView.webContents.isDestroyed()) {
    return;
  }

  if (playerView.webContents.isDevToolsOpened()) {
    playerView.webContents.closeDevTools();
  } else {
    playerView.webContents.openDevTools({ mode: 'detach' });
  }
}

function attachShortcuts(webContents) {
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') {
      return;
    }

    const key = input.key.toLowerCase();
    const isDevToolsShortcut = input.key === 'F12' || (input.control && input.shift && key === 'i');
    const isResyncShortcut = input.control && input.shift && key === 't';
    const isHomeShortcut = input.control && input.shift && key === 'h';
    const isCleanUiShortcut = input.control && input.shift && key === 'u';
    const isExtractShortcut = input.control && input.shift && key === 'e';
    const isSkipNextShortcut = input.control && input.shift && key === 'n';

    if (isDevToolsShortcut) {
      event.preventDefault();
      togglePlayerDevTools();
      return;
    }

    if (input.key === 'F11' && mainWindow && !mainWindow.isDestroyed()) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      return;
    }

    if (isResyncShortcut) {
      event.preventDefault();
      tuneToLiveSchedule(true);
      return;
    }

    if (isHomeShortcut && playerView && !playerView.webContents.isDestroyed()) {
      event.preventDefault();
      scheduledWatchUrl = null;
      pendingPostAuthResume = false;
      didVisitAuthOrProfile = false;
      if (postAuthResumeTimerId) {
        clearTimeout(postAuthResumeTimerId);
        postAuthResumeTimerId = null;
      }
      playerView.webContents.loadURL(maxHomeUrl);
      return;
    }

    if (isCleanUiShortcut && playerView && !playerView.webContents.isDestroyed()) {
      event.preventDefault();
      playerView.webContents.send('player:toggle-clean-ui');
      return;
    }

    if (isExtractShortcut && playerView && !playerView.webContents.isDestroyed()) {
      event.preventDefault();
      playerView.webContents.send('player:extract-episodes');
      return;
    }

    if (input.key === 'Escape' && isSkipConfirmOpen) {
      event.preventDefault();
      isSkipConfirmOpen = false;
      sendOverlayEvent('overlay:close-skip-confirm');
      setOverlayInteractive(false);
      return;
    }

    if (isSkipNextShortcut) {
      event.preventDefault();
      openSkipConfirmPrompt();
    }
  });
}

function createMainWindowWithSplash() {
  loadPreferences();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    backgroundColor: '#0d0d0d',
    autoHideMenuBar: true,
    icon: fs.existsSync(appIconPath) ? appIconPath : undefined,
    title: 'Cartoon TV - Max Linear Player'
  });

  splashView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  isSplashActive = true;
  isSplashDismissScheduled = false;
  splashShownAt = Date.now();
  mainWindow.contentView.addChildView(splashView);
  syncBounds();

  splashView.webContents.once('did-finish-load', () => {
    updateSplashInfo(latestSplashInfo.blockName, latestSplashInfo.statusText);
  });
  splashView.webContents.loadFile(path.join(__dirname, 'splash.html'));

  splashSafetyTimerId = setTimeout(() => {
    requestDismissSplash('safetyTimeout');
  }, maxSplashTimeoutMs);

  attachShortcuts(mainWindow.webContents);

  mainWindow.on('resize', syncBounds);
  mainWindow.on('move', syncBounds);
  mainWindow.on('maximize', syncBounds);
  mainWindow.on('unmaximize', syncBounds);
  mainWindow.on('enter-full-screen', ensureOverlayVisible);
  mainWindow.on('leave-full-screen', ensureOverlayVisible);
  mainWindow.on('focus', ensureOverlayVisible);
  mainWindow.on('restore', ensureOverlayVisible);

  mainWindow.on('minimize', () => {
    setOverlayInteractive(false);
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    if (fallbackClockIntervalId) {
      clearInterval(fallbackClockIntervalId);
      fallbackClockIntervalId = null;
    }
    if (splashHideTimerId) {
      clearTimeout(splashHideTimerId);
      splashHideTimerId = null;
    }
    if (splashSafetyTimerId) {
      clearTimeout(splashSafetyTimerId);
      splashSafetyTimerId = null;
    }
    if (playerBootTimerId) {
      clearTimeout(playerBootTimerId);
      playerBootTimerId = null;
    }
    if (postAuthResumeTimerId) {
      clearTimeout(postAuthResumeTimerId);
      postAuthResumeTimerId = null;
    }

    mainWindow = null;
    splashView = null;
    playerView = null;
    overlayWindow = null;
  });
}

function initializePlayerAndOverlay() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  const playerSession = session.fromPartition(sessionPartition);
  playerSession.setUserAgent(buildCleanUserAgent(playerSession.getUserAgent()), preferredAcceptLanguage);

  playerSession.webRequest.onBeforeSendHeaders((details, callback) => {
    details.requestHeaders['Accept-Language'] = preferredAcceptLanguage;
    callback({ requestHeaders: details.requestHeaders });
  });

  try {
    playerSession.setSpellCheckerLanguages(['pt-BR']);
  } catch (_error) {}

  playerView = new WebContentsView({
    webPreferences: {
      partition: sessionPartition,
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Insere playerView abaixo da splashView (indice 0) para carregar o episodio em segundo plano
  mainWindow.contentView.addChildView(playerView, 0);

  // Janela filha transparente com ignoreMouseEvents + forward permite click-through e hover seletivo no controle de volume
  overlayWindow = new BrowserWindow({
    parent: mainWindow,
    transparent: true,
    frame: false,
    focusable: false,
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  setOverlayInteractive(false);
  overlayWindow.loadFile(path.join(__dirname, 'overlay.html'));

  overlayWindow.webContents.once('did-finish-load', () => {
    syncBounds();
    broadcastVolumeState(false);
    if (!isSplashActive) {
      overlayWindow.showInactive();
      sendOverlayUpdate({ showBanner: true, showChannelBadge: true });
    }
  });

  playerView.webContents.on('did-finish-load', () => {
    sendPlayerTarget();
    handleNavigationEvent(playerView.webContents.getURL(), 'did-finish-load');
  });

  playerView.webContents.on('did-navigate', (_event, url) => {
    handleNavigationEvent(url, 'did-navigate');
  });

  playerView.webContents.on('did-navigate-in-page', (_event, url) => {
    sendPlayerTarget();
    handleNavigationEvent(url, 'did-navigate-in-page');
  });

  playerView.webContents.on('enter-html-full-screen', () => {
    ensureOverlayVisible();
  });

  playerView.webContents.on('leave-html-full-screen', () => {
    ensureOverlayVisible();
  });

  attachShortcuts(playerView.webContents);

  syncBounds();
  startFallbackClockLoop();
  tuneToLiveSchedule(true);
}

ipcMain.handle('player:get-target', () => {
  if (!currentProgram) {
    return null;
  }

  return {
    episode: currentProgram.current,
    slotIndex: currentProgram.slotIndex,
    dateSeed: currentProgram.dateSeed,
    offsetSeconds: currentProgram.offsetSeconds,
    startFromBeginning: currentProgram.offsetSeconds === 0,
    tunedAt: tunedAtTimestamp,
    shouldAutoSeek: !isPlaceholderUrl(currentProgram.current.url),
    overlayConfig: getOverlayConfig()
  };
});

ipcMain.on('channel:skip-next', () => {
  isSkipConfirmOpen = false;
  skipToNextProgram();
});

ipcMain.on('player:ready-for-reveal', () => {
  requestDismissSplash('videoReady');
});

ipcMain.on('player:home-auth-status', (_event, data) => {
  if (!data || !data.isLoggedIn || !scheduledWatchUrl || !pendingPostAuthResume) {
    return;
  }

  if (coldStartRetryCount >= 2) {
    return;
  }

  coldStartRetryCount += 1;
  pendingPostAuthResume = false;
  schedulePostHomeResume(`sessao pronta (tentativa ${coldStartRetryCount})`, 700);
});

ipcMain.on('overlay:skip-modal-state', (_event, isOpen) => {
  isSkipConfirmOpen = Boolean(isOpen);
});

ipcMain.on('player:duration-detected', (_event, data) => {
  if (!data || !data.url || !Number.isFinite(Number(data.duration))) {
    return;
  }

  try {
    const updated = updateEpisodeDuration(data.url, data.duration, getScheduleOptions());
    if (updated) {
      console.log(`[Catalogo] Duracao real atualizada (${Math.round(data.duration)}s) para ${data.url}`);
    }
  } catch (_error) {}
});

ipcMain.on('player:episode-watched', (_event, data) => {
  if (!data) {
    return;
  }

  const catalogMatch = data.url ? findEpisodeByUrl(data.url, getScheduleOptions()) : null;
  const resolvedEpisodeId = (catalogMatch && catalogMatch.episode.id)
    || data.episodeId
    || (currentProgram && currentProgram.current.id);

  if (!resolvedEpisodeId) {
    return;
  }

  const dateSeed = data.dateSeed || (currentProgram && currentProgram.dateSeed) || formatLocalDateSeed(new Date());
  const programming = loadProgramming();
  const maxEntries = programming && Number.isFinite(programming.historyMaxEntries)
    ? programming.historyMaxEntries
    : 1500;

  const didMark = markEpisodeWatchedToday(resolvedEpisodeId, dateSeed, {
    historyPath,
    maxEntries
  });

  if (didMark) {
    const percent = Math.round(Math.min(1, Math.max(0, Number(data.progressRatio) || 0)) * 100);
    console.log(`[Historico] Episodio marcado como assistido hoje (${dateSeed}): ${resolvedEpisodeId} (motivo=${data.reason || 'watched'}, progresso=${percent}%)`);
  }
});

ipcMain.handle('player:get-volume', () => ({
  volume: volumeState.volume,
  muted: volumeState.muted
}));

ipcMain.on('overlay:set-interactive', (_event, interactive) => {
  setOverlayInteractive(Boolean(interactive));
});

ipcMain.on('volume:set', (_event, data) => {
  if (!data) {
    return;
  }

  const nextVolume = clampVolume(data.volume);
  const nextMuted = nextVolume === 0 ? true : Boolean(data.muted);
  updateVolumeState(nextVolume, nextMuted, data.showOsd !== false);
});

ipcMain.on('volume:adjust', (_event, data) => {
  const delta = data && Number.isFinite(Number(data.delta)) ? Number(data.delta) : 0;
  const baseVolume = volumeState.muted && delta > 0 ? volumeState.volume : (volumeState.muted ? 0 : volumeState.volume);
  const nextVolume = clampVolume(baseVolume + delta);
  const nextMuted = nextVolume === 0;
  updateVolumeState(nextVolume, nextMuted, true);
});

ipcMain.on('volume:toggle-mute', () => {
  const nextMuted = !volumeState.muted;
  const nextVolume = !nextMuted && volumeState.volume === 0 ? 0.5 : volumeState.volume;
  updateVolumeState(nextVolume, nextMuted, true);
});

ipcMain.on('player:watch-detected', (_event, data) => {
  if (!data || !data.url || !isWatchUrl(data.url)) {
    return;
  }

  const normalizedUrl = normalizeWatchUrl(data.url);
  const matchesCurrentScheduled = currentProgram && normalizeWatchUrl(currentProgram.current.url) === normalizedUrl;
  const isNewWatchSession = lastAnnouncedWatchUrl !== normalizedUrl;

  if (matchesCurrentScheduled) {
    manualMediaOverride = null;
  } else {
    const catalogMatch = findEpisodeByUrl(data.url, getScheduleOptions());
    if (catalogMatch) {
      manualMediaOverride = {
        url: normalizedUrl,
        showTitle: catalogMatch.episode.showTitle,
        episodeTitle: catalogMatch.episode.episodeTitle,
        durationSeconds: Number(data.durationSeconds) || catalogMatch.episode.durationSeconds,
        fromCatalog: true
      };
    } else {
      const incomingShowTitle = (data.showTitle || '').trim();
      const incomingEpisodeTitle = (data.episodeTitle || '').trim();
      const previousOverride = manualMediaOverride && manualMediaOverride.url === normalizedUrl ? manualMediaOverride : null;

      manualMediaOverride = {
        url: normalizedUrl,
        showTitle: incomingShowTitle || (previousOverride && previousOverride.showTitle) || 'Max Ao Vivo',
        episodeTitle: incomingEpisodeTitle || (previousOverride && previousOverride.episodeTitle) || '',
        durationSeconds: Number(data.durationSeconds) || (previousOverride && previousOverride.durationSeconds) || 0,
        fromCatalog: false
      };
    }
  }

  if (Number.isFinite(data.durationSeconds) && data.durationSeconds > 15) {
    const currentTime = Math.max(0, Number(data.currentTime) || 0);
    playbackState = {
      hasLiveVideoTime: true,
      currentTime,
      durationSeconds: data.durationSeconds,
      remainingSeconds: Math.max(0, data.durationSeconds - currentTime),
      lastUpdatedAt: Date.now()
    };
  }

  const activeInfo = getActiveMediaInfo();
  const shouldFlashBanner = isNewWatchSession || Boolean(data.forceBanner);

  if (isNewWatchSession) {
    lastAnnouncedWatchUrl = normalizedUrl;
    console.log(`[Canal] Reproducao detectada (${data.source || 'watch'}): ${activeInfo.showTitle}${activeInfo.episodeTitle ? ` - ${activeInfo.episodeTitle}` : ''} | ${data.url}`);
  }

  sendOverlayUpdate({
    showBanner: shouldFlashBanner,
    showChannelBadge: isNewWatchSession
  });
});

ipcMain.on('player:video-log', (_event, snapshot) => {
  if (!snapshot) {
    return;
  }

  const durationText = snapshot.duration !== null ? `${snapshot.duration}s` : 'NaN';
  const errorText = snapshot.error ? `code=${snapshot.error.code} (${snapshot.error.message})` : 'none';
  console.log(
    `[Video] evento=${snapshot.reason} | readyState=${snapshot.readyState} | currentTime=${snapshot.currentTime}s | duration=${durationText} | paused=${snapshot.paused} | size=${snapshot.videoWidth}x${snapshot.videoHeight} | error=${errorText} | cleanMode=${snapshot.cleanMode}`
  );
});

ipcMain.on('player:audio-log', (_event, message) => {
  if (message) {
    console.log(`[Audio] ${message}`);
  }
});

ipcMain.on('catalog:save-extracted', (_event, payload) => {
  try {
    const result = mergeEpisodesIntoCatalog(payload, getScheduleOptions());
    const showUpper = String(result.showTitle || 'SERIE').toUpperCase();
    let toastMessage = '';
    let toastTone = 'info';

    if (result.addedCount > 0) {
      const unit = result.addedCount === 1 ? 'EP' : 'EPS';
      toastMessage = `CATÁLOGO: +${result.addedCount} ${unit} (${showUpper})`;
      toastTone = 'success';

      currentProgram = getCurrentProgram(new Date(), getScheduleOptions());
      tunedAtTimestamp = Date.now();
      sendOverlayUpdate({ showBanner: false, showChannelBadge: false });

      console.log(
        `[Catalogo] +${result.addedCount} episodio(s) salvo(s) no bloco "${result.blockKey}" (${result.showTitle}). Total no bloco: ${result.totalInBlock}. Placeholders removidos: ${result.removedPlaceholdersCount}. Grade recarregada (aperte Ctrl+Shift+T para sintonizar).`
      );
    } else if (result.skippedCount > 0) {
      toastMessage = `CATÁLOGO: 0 NOVOS (${showUpper} — ${result.skippedCount} JÁ SALVOS)`;
      toastTone = 'warning';
      console.log(`[Catalogo] Nenhum episodio novo para "${result.showTitle}" (${result.skippedCount} ja estavam no catalog.json).`);
    } else {
      toastMessage = 'CATÁLOGO: NENHUM EPISÓDIO ENCONTRADO NESTA PÁGINA';
      toastTone = 'warning';
      console.warn('[Catalogo] Nenhum link /video/watch/ encontrado no DOM atual. Abra uma temporada e role a lista de episodios antes de apertar Ctrl+Shift+E.');
    }

    ensureOverlayVisible();
    sendOverlayEvent('overlay:catalog-toast', {
      message: toastMessage,
      tone: toastTone,
      durationMs: 3600
    });
  } catch (error) {
    console.error('[Catalogo] Erro ao salvar episodios:', error.message);
    ensureOverlayVisible();
    sendOverlayEvent('overlay:catalog-toast', {
      message: 'CATÁLOGO: ERRO AO SALVAR EPISÓDIOS',
      tone: 'error',
      durationMs: 3600
    });
  }
});

ipcMain.on('player:time-update', (_event, data) => {
  if (!data) {
    return;
  }

  const isManualWatch = Boolean(manualMediaOverride) || Boolean(data.isWatchPage);
  if (!isManualWatch && currentProgram && data.episodeId && data.episodeId !== currentProgram.current.id) {
    return;
  }

  playbackState = {
    hasLiveVideoTime: true,
    currentTime: Number(data.currentTime) || 0,
    durationSeconds: Number(data.duration) || (currentProgram ? currentProgram.current.durationSeconds : 0),
    remainingSeconds: Number(data.remainingSeconds) || 0,
    lastUpdatedAt: Date.now()
  };

  const payload = buildOverlayPayload({ showBanner: false, showChannelBadge: false });
  if (payload) {
    sendOverlayEvent('overlay:time-sync', payload);
  }
});

ipcMain.on('player:up-next-warning', (_event, data) => {
  if (!currentProgram || !data) {
    return;
  }

  const config = getOverlayConfig();
  const remainingSeconds = Number(data.remainingSeconds);
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= config.upNextHideBeforeEndSeconds) {
    return;
  }

  playbackState = {
    hasLiveVideoTime: true,
    currentTime: Number(data.currentTime) || playbackState.currentTime,
    durationSeconds: Number(data.duration) || currentProgram.current.durationSeconds,
    remainingSeconds,
    lastUpdatedAt: Date.now()
  };

  const payload = buildOverlayPayload({ showBanner: false, showChannelBadge: false });
  if (payload) {
    sendOverlayEvent('overlay:up-next-bumper', payload);
  }
});

ipcMain.on('player:up-next-clear', () => {
  sendOverlayEvent('overlay:up-next-hide');
});

ipcMain.on('player:episode-ended', (_event, details) => {
  if (isTransitioningEpisode || !currentProgram) {
    return;
  }

  if (manualMediaOverride && !manualMediaOverride.fromCatalog) {
    return;
  }

  if (details && details.episodeId && details.episodeId !== currentProgram.current.id) {
    return;
  }

  isTransitioningEpisode = true;

  try {
    const nextProgram = getNextProgram({
      slotIndex: currentProgram.slotIndex,
      dateSeed: currentProgram.dateSeed,
      episodeId: currentProgram.current.id
    }, new Date(), getScheduleOptions());
    loadProgram(nextProgram, true);
  } catch (error) {
    console.error('[Canal] Erro ao avancar para o proximo episodio:', error.message);
    isTransitioningEpisode = false;
  }
});

ipcMain.on('overlay:toggle-banner', () => {
  ensureOverlayVisible();
  const payload = buildOverlayPayload({ showBanner: true, showChannelBadge: false });
  if (payload) {
    sendOverlayEvent('overlay:toggle-banner', payload);
  }
});

app.whenReady().then(async () => {
  createMainWindowWithSplash();

  // Castlabs Electron requer aguardar o Widevine CDM estar pronto antes de abrir o player DRM
  if (components && typeof components.whenReady === 'function') {
    await components.whenReady();
    console.log('[Widevine] components.status():', JSON.stringify(components.status(), null, 2));
  } else {
    console.warn('[Widevine] Modulo components indisponivel. Confirme se instalou o Castlabs Electron (+wvcus).');
  }

  try {
    const previewProgram = getCurrentProgram(new Date(), getScheduleOptions());
    updateSplashInfo(previewProgram.timeBlockLabel || previewProgram.current.showTitle, 'SINTONIZANDO...');
  } catch (_error) {}

  // Da folga inicial de CPU/GPU para a animacao de entrada da splash rodar lisa antes de carregar a SPA da Max
  const elapsedMs = Date.now() - splashShownAt;
  const delayMs = Math.max(0, splashHeroHeadStartMs - elapsedMs);
  playerBootTimerId = setTimeout(() => {
    playerBootTimerId = null;
    initializePlayerAndOverlay();
  }, delayMs);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
