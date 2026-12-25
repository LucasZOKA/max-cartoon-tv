const fs = require('fs');
const path = require('path');

const defaultCatalogPath = path.join(__dirname, 'catalog.json');
const fallbackSchedulePath = path.join(__dirname, 'schedule.json');
const defaultProgrammingPath = path.join(__dirname, 'programming.json');
const defaultHistoryPath = path.join(__dirname, 'userData', 'history.json');
const secondsPerDay = 86400;
const defaultHistoryMaxEntries = 1500;

const weekdayKeys = [
  'domingo',
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado'
];

const defaultOverlayConfig = {
  channelLabel: 'CANAL 01 | CN VINTAGE',
  channelBadgeDurationMs: 3000,
  bannerAutoShowMs: 5000,
  upNextTriggerSeconds: 35,
  upNextDurationSeconds: 15,
  upNextHideBeforeEndSeconds: 5,
  midEpisodeStartChance: 0.35,
  minRemainingForMidStartSeconds: 180,
  maxMidStartRatio: 0.65
};

const knownSeriesAliases = {
  adventureTime: { key: 'horaDeAventura', showTitle: 'Hora de Aventura', durationSeconds: 660 },
  horaDeAventura: { key: 'horaDeAventura', showTitle: 'Hora de Aventura', durationSeconds: 660 },
  regularShow: { key: 'apenasUmShow', showTitle: 'Apenas um Show', durationSeconds: 660 },
  apenasUmShow: { key: 'apenasUmShow', showTitle: 'Apenas um Show', durationSeconds: 660 },
  courageTheCowardlyDog: { key: 'coragemOCaoCovarde', showTitle: 'Coragem, o Cão Covarde', durationSeconds: 1320 },
  coragemOCaoCovarde: { key: 'coragemOCaoCovarde', showTitle: 'Coragem, o Cão Covarde', durationSeconds: 1320 },
  thePowerpuffGirls: { key: 'asMeninasSuperpoderosas', showTitle: 'As Meninas Superpoderosas', durationSeconds: 1320 },
  asMeninasSuperpoderosas: { key: 'asMeninasSuperpoderosas', showTitle: 'As Meninas Superpoderosas', durationSeconds: 1320 },
  ben10: { key: 'ben10', showTitle: 'Ben 10', durationSeconds: 1380 },
  ben10AlienForce: { key: 'ben10ForcaAlienigena', showTitle: 'Ben 10: Força Alienígena', durationSeconds: 1380 },
  ben10UltimateAlien: { key: 'ben10SupremaciaAlienigena', showTitle: 'Ben 10: Supremacia Alienígena', durationSeconds: 1380 },
  ben10Omniverse: { key: 'ben10Omniverse', showTitle: 'Ben 10: Omniverse', durationSeconds: 1380 },
  dexterSlaboratory: { key: 'laboratorioDeDexter', showTitle: 'O Laboratório de Dexter', durationSeconds: 1320 },
  johnnyBravo: { key: 'johnnyBravo', showTitle: 'Johnny Bravo', durationSeconds: 1320 },
  cowAndChicken: { key: 'aVacaEOFrango', showTitle: 'A Vaca e o Frango', durationSeconds: 1320 },
  edEddNeddy: { key: 'duDuduEEdu', showTitle: 'Du, Dudu e Edu', durationSeconds: 1320 },
  theGrimAdventuresOfBillyMandy: { key: 'asTerriveisAventurasDeBillyEMandy', showTitle: 'As Terríveis Aventuras de Billy e Mandy', durationSeconds: 1320 },
  codenameKidsNextDoor: { key: 'kndATurmaDoBairro', showTitle: 'KND - A Turma do Bairro', durationSeconds: 1320 },
  fosterShomeForImaginaryFriends: { key: 'aMansaoFosterParaAmigosImaginarios', showTitle: 'A Mansão Foster para Amigos Imaginários', durationSeconds: 1320 },
  tomAndJerry: { key: 'tomEJerry', showTitle: 'Tom e Jerry', durationSeconds: 450 },
  whatSnewScoobyDoo: { key: 'oQueHaDeNovoScoobyDoo', showTitle: 'O Que Há de Novo, Scooby-Doo?', durationSeconds: 1320 },
  scoobyDooWhereAreYou: { key: 'scoobyDooCadeVoce', showTitle: 'Scooby-Doo, Cadê Você?', durationSeconds: 1320 },
  looneyTunesCartoons: { key: 'looneyTunesCartoons', showTitle: 'Looney Tunes Cartoons', durationSeconds: 720 },
  theAmazingWorldOfGumball: { key: 'oIncrivelMundoDeGumball', showTitle: 'O Incrível Mundo de Gumball', durationSeconds: 660 },
  stevenUniverse: { key: 'stevenUniverso', showTitle: 'Steven Universo', durationSeconds: 660 },
  clarence: { key: 'clarencioOOtimista', showTitle: 'Clarêncio, o Otimista', durationSeconds: 660 },
  jorelSbrother: { key: 'irmaoDoJorel', showTitle: 'Irmão do Jorel', durationSeconds: 660 },
  weBareBears: { key: 'ursosSemCurso', showTitle: 'Ursos Sem Curso', durationSeconds: 660 },
  samuraiJack: { key: 'samuraiJack', showTitle: 'Samurai Jack', durationSeconds: 1320 },
  teenTitans: { key: 'osJovensTitas', showTitle: 'Os Jovens Titãs', durationSeconds: 1320 },
  justiceLeague: { key: 'ligaDaJustica', showTitle: 'Liga da Justiça', durationSeconds: 1320 },
  batmanTheAnimatedSeries: { key: 'batmanASerieAnimada', showTitle: 'Batman: A Série Animada', durationSeconds: 1320 },
  overTheGardenWall: { key: 'oSegredoAlemDoJardim', showTitle: 'O Segredo Além do Jardim', durationSeconds: 660 },
  rickAndMorty: { key: 'rickAndMorty', showTitle: 'Rick and Morty', durationSeconds: 1380 },
  aquaTeenHungerForce: { key: 'aquaTeenOEsquadraoForcaTotal', showTitle: 'Aqua Teen: O Esquadrão Força Total', durationSeconds: 660 }
};

function sanitizeText(text) {
  return String(text || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashDateSeed(seedString) {
  let hash = 2166136261;
  for (let index = 0; index < seedString.length; index += 1) {
    hash ^= seedString.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRng(seedString) {
  let state = hashDateSeed(seedString) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng(items, rng) {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    const temp = copy[index];
    copy[index] = copy[swapIndex];
    copy[swapIndex] = temp;
  }
  return copy;
}

function formatLocalDateSeed(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getWeekdayKey(date) {
  return weekdayKeys[date.getDay()] || 'segunda';
}

function parseClockToSeconds(clockText) {
  const match = String(clockText || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) {
    return 0;
  }

  const hours = Number(match[1]) || 0;
  const minutes = Number(match[2]) || 0;
  const seconds = Number(match[3]) || 0;
  return (hours * 3600) + (minutes * 60) + seconds;
}

function normalizeWatchUrl(url) {
  if (typeof url !== 'string' || !url.trim()) {
    return '';
  }

  try {
    const parsed = new URL(url.trim());
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '').toLowerCase();
  } catch (_error) {
    return url.trim().replace(/\/+$/, '').toLowerCase();
  }
}

function getPlaceholderReason(url) {
  if (typeof url !== 'string' || !url.trim()) {
    return 'URL ausente ou vazia';
  }
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return 'URL nao comeca com http:// ou https://';
  }
  if (url.includes('SEU-ID-EPISODIO') || url.includes('PLACEHOLDER')) {
    return 'URL contem marcador de exemplo ("SEU-ID-EPISODIO")';
  }
  return null;
}

function isPlaceholderUrl(url) {
  return getPlaceholderReason(url) !== null;
}

function validateEpisode(episode) {
  if (!episode || !episode.id || !episode.url || !Number.isFinite(episode.durationSeconds) || episode.durationSeconds <= 0) {
    throw new Error(`Episodio invalido no catalogo: ${JSON.stringify(episode)}`);
  }
}

function loadCatalog(customPath) {
  const targetPath = customPath || (fs.existsSync(defaultCatalogPath) ? defaultCatalogPath : fallbackSchedulePath);
  const rawContent = fs.readFileSync(targetPath, 'utf8');
  const parsed = JSON.parse(rawContent);

  const baseTime = Array.isArray(parsed) ? '00:00:00' : (parsed.baseTime || '00:00:00');
  const customOverlayConfig = !Array.isArray(parsed) && parsed.overlayConfig ? parsed.overlayConfig : {};
  const overlayConfig = {
    ...defaultOverlayConfig,
    ...customOverlayConfig
  };

  let rawBlocks = {};
  if (Array.isArray(parsed)) {
    rawBlocks = { geral: parsed };
  } else if (parsed.blocks && typeof parsed.blocks === 'object') {
    rawBlocks = parsed.blocks;
  } else if (Array.isArray(parsed.episodes)) {
    rawBlocks = { geral: parsed.episodes };
  }

  const allBlocks = {};
  const realBlocks = {};
  let validEpisodeCount = 0;
  let placeholderEpisodeCount = 0;

  for (const [blockName, episodeList] of Object.entries(rawBlocks)) {
    if (!Array.isArray(episodeList) || episodeList.length === 0) {
      continue;
    }

    const validInBlock = [];
    for (const episode of episodeList) {
      validateEpisode(episode);
      if (isPlaceholderUrl(episode.url)) {
        placeholderEpisodeCount += 1;
      } else {
        validEpisodeCount += 1;
        validInBlock.push(episode);
      }
    }

    allBlocks[blockName] = episodeList;
    if (validInBlock.length > 0) {
      realBlocks[blockName] = validInBlock;
    }
  }

  if (Object.keys(allBlocks).length === 0) {
    throw new Error('catalog.json precisa conter ao menos um bloco com episodios validos.');
  }

  const activeBlocks = validEpisodeCount > 0 ? realBlocks : allBlocks;

  return {
    sourcePath: targetPath,
    baseTime,
    overlayConfig,
    blocks: activeBlocks,
    allBlocks,
    validEpisodeCount,
    placeholderEpisodeCount
  };
}

function loadProgramming(customPath) {
  const targetPath = customPath || defaultProgrammingPath;
  if (!fs.existsSync(targetPath)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !parsed.timeBlocks) {
      return null;
    }
    return parsed;
  } catch (error) {
    console.warn('[Programacao] Falha ao ler programming.json; usando grade padrao:', error.message);
    return null;
  }
}

function loadHistory(historyPath = defaultHistoryPath) {
  try {
    if (!fs.existsSync(historyPath)) {
      return { entries: [], watchedToday: {} };
    }

    const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    const entries = parsed && Array.isArray(parsed.entries) ? parsed.entries : [];
    const watchedToday = parsed && parsed.watchedToday && typeof parsed.watchedToday === 'object'
      ? parsed.watchedToday
      : {};

    return { entries, watchedToday };
  } catch (_error) {
    return { entries: [], watchedToday: {} };
  }
}

function getWatchedTodayIds(dateSeed, historyPath = defaultHistoryPath) {
  const history = loadHistory(historyPath);
  const list = history.watchedToday && Array.isArray(history.watchedToday[dateSeed])
    ? history.watchedToday[dateSeed]
    : [];
  return new Set(list.map(String));
}

function pruneOldWatchedDays(watchedToday, keepDays = 14) {
  const keys = Object.keys(watchedToday || {}).sort();
  if (keys.length <= keepDays) {
    return watchedToday;
  }

  const trimmed = {};
  for (const key of keys.slice(keys.length - keepDays)) {
    trimmed[key] = watchedToday[key];
  }
  return trimmed;
}

function markEpisodeWatchedToday(episodeId, dateSeed, options = {}) {
  if (!episodeId || !dateSeed) {
    return false;
  }

  const historyPath = options.historyPath || defaultHistoryPath;
  const maxEntries = Number.isFinite(options.maxEntries) ? options.maxEntries : defaultHistoryMaxEntries;
  const safeId = String(episodeId);
  const safeDate = String(dateSeed);

  try {
    const history = loadHistory(historyPath);
    if (!Array.isArray(history.watchedToday[safeDate])) {
      history.watchedToday[safeDate] = [];
    }

    if (history.watchedToday[safeDate].includes(safeId)) {
      return false;
    }

    history.watchedToday[safeDate].push(safeId);
    history.watchedToday = pruneOldWatchedDays(history.watchedToday, 14);

    const alreadyInEntries = history.entries.some(
      (entry) => entry && entry.episodeId === safeId && entry.dateSeed === safeDate
    );
    if (!alreadyInEntries) {
      history.entries.push({
        episodeId: safeId,
        dateSeed: safeDate
      });
    }

    if (history.entries.length > maxEntries) {
      history.entries = history.entries.slice(history.entries.length - maxEntries);
    }

    fs.mkdirSync(path.dirname(historyPath), { recursive: true });
    fs.writeFileSync(historyPath, `${JSON.stringify(history, null, 2)}\n`, 'utf8');
    return true;
  } catch (_error) {
    return false;
  }
}

function getPriorHistoryIds(currentDateSeed, historyPath = defaultHistoryPath) {
  const history = loadHistory(historyPath);
  const recentIds = new Set();

  // Ignora entradas do mesmo dateSeed para manter determinismo ao fechar e reabrir no mesmo dia
  for (const entry of history.entries) {
    if (entry && entry.episodeId && entry.dateSeed !== currentDateSeed) {
      recentIds.add(String(entry.episodeId));
    }
  }

  return recentIds;
}

function recordEpisodeInHistory(episodeId, dateSeed, options = {}) {
  if (!episodeId || !dateSeed) {
    return false;
  }

  const historyPath = options.historyPath || defaultHistoryPath;
  const maxEntries = Number.isFinite(options.maxEntries) ? options.maxEntries : defaultHistoryMaxEntries;

  try {
    const history = loadHistory(historyPath);
    const alreadyRecordedToday = history.entries.some(
      (entry) => entry && entry.episodeId === episodeId && entry.dateSeed === dateSeed
    );

    if (alreadyRecordedToday) {
      return false;
    }

    history.entries.push({
      episodeId: String(episodeId),
      dateSeed: String(dateSeed)
    });

    if (history.entries.length > maxEntries) {
      history.entries = history.entries.slice(history.entries.length - maxEntries);
    }

    fs.mkdirSync(path.dirname(historyPath), { recursive: true });
    fs.writeFileSync(historyPath, `${JSON.stringify(history, null, 2)}\n`, 'utf8');
    return true;
  } catch (_error) {
    return false;
  }
}

function findEpisodeByUrl(targetUrl, options = {}) {
  const normalizedTarget = normalizeWatchUrl(targetUrl);
  if (!normalizedTarget) {
    return null;
  }

  const catalog = options.catalog || loadCatalog(options.catalogPath || options.schedulePath);
  for (const [blockName, episodeList] of Object.entries(catalog.allBlocks)) {
    for (const episode of episodeList) {
      if (normalizeWatchUrl(episode.url) === normalizedTarget) {
        return { blockName, episode };
      }
    }
  }

  return null;
}

function resolveAnchorDate(baseTime, now) {
  if (typeof baseTime === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(baseTime.trim())) {
    const parts = baseTime.trim().split(':').map(Number);
    const hours = parts[0] || 0;
    const minutes = parts[1] || 0;
    const seconds = parts[2] || 0;

    const anchor = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hours,
      minutes,
      seconds,
      0
    );

    if (anchor.getTime() > now.getTime()) {
      anchor.setDate(anchor.getDate() - 1);
    }

    return anchor;
  }

  const parsedDate = new Date(baseTime);
  if (!Number.isNaN(parsedDate.getTime())) {
    return parsedDate;
  }

  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

function buildDayTimeWindows(programming) {
  if (!programming || !programming.timeBlocks) {
    return [
      {
        timeBlockKey: 'geral',
        timeBlockLabel: 'Programação Geral',
        timeBlockWindow: '00:00-24:00',
        startSeconds: 0,
        endSeconds: secondsPerDay
      }
    ];
  }

  const windows = [];

  for (const [timeBlockKey, blockConfig] of Object.entries(programming.timeBlocks)) {
    if (!blockConfig || !blockConfig.startTime || !blockConfig.endTime) {
      continue;
    }

    const startSeconds = parseClockToSeconds(blockConfig.startTime);
    const endSeconds = parseClockToSeconds(blockConfig.endTime);
    const label = blockConfig.label || timeBlockKey;
    const windowLabel = `${blockConfig.startTime}-${blockConfig.endTime}`;

    if (endSeconds > startSeconds) {
      windows.push({
        timeBlockKey,
        timeBlockLabel: label,
        timeBlockWindow: windowLabel,
        startSeconds,
        endSeconds
      });
    } else if (endSeconds < startSeconds) {
      if (endSeconds > 0) {
        windows.push({
          timeBlockKey,
          timeBlockLabel: label,
          timeBlockWindow: windowLabel,
          startSeconds: 0,
          endSeconds
        });
      }
      if (startSeconds < secondsPerDay) {
        windows.push({
          timeBlockKey,
          timeBlockLabel: label,
          timeBlockWindow: windowLabel,
          startSeconds,
          endSeconds: secondsPerDay
        });
      }
    }
  }

  windows.sort((a, b) => a.startSeconds - b.startSeconds);

  if (windows.length === 0) {
    return [
      {
        timeBlockKey: 'geral',
        timeBlockLabel: 'Programação Geral',
        timeBlockWindow: '00:00-24:00',
        startSeconds: 0,
        endSeconds: secondsPerDay
      }
    ];
  }

  return windows;
}

function resolveSeriesForBlock(catalog, programming, dayOfWeek, timeBlockKey) {
  const allCatalogKeys = Object.keys(catalog.blocks);
  if (!programming) {
    return allCatalogKeys;
  }

  const dayConfig = programming.days && programming.days[dayOfWeek];
  const configuredKeys = Array.isArray(dayConfig && dayConfig[timeBlockKey])
    ? dayConfig[timeBlockKey]
    : [];

  const filterExisting = (keys) => {
    const seen = new Set();
    const valid = [];
    for (const key of keys) {
      if (seen.has(key)) {
        continue;
      }
      if (Array.isArray(catalog.blocks[key]) && catalog.blocks[key].length > 0) {
        seen.add(key);
        valid.push(key);
      }
    }
    return valid;
  };

  const dayValid = filterExisting(configuredKeys);
  if (dayValid.length > 0) {
    return dayValid;
  }

  const defaultKeys = Array.isArray(programming.defaultBlocks && programming.defaultBlocks[timeBlockKey])
    ? programming.defaultBlocks[timeBlockKey]
    : [];
  const defaultValid = filterExisting(defaultKeys);
  if (defaultValid.length > 0) {
    return defaultValid;
  }

  return allCatalogKeys;
}

function buildPrioritizedQueue(episodes, priorHistoryIds, rng) {
  const unseen = [];
  const seen = [];

  for (const episode of episodes) {
    if (priorHistoryIds.has(String(episode.id))) {
      seen.push(episode);
    } else {
      unseen.push(episode);
    }
  }

  return [...shuffleWithRng(unseen, rng), ...shuffleWithRng(seen, rng)];
}

function parseDateSeedToLocalDate(dateSeed) {
  const match = String(dateSeed || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return new Date();
  }

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
}

function generateDailySchedule(catalog, dateSeed, options = {}) {
  const programming = options.programming !== undefined
    ? options.programming
    : loadProgramming(options.programmingPath);
  const seedDate = parseDateSeedToLocalDate(dateSeed);
  const dayOfWeek = options.dayOfWeek || getWeekdayKey(seedDate);
  const priorHistoryIds = options.priorHistoryIds || getPriorHistoryIds(dateSeed, options.historyPath);
  const rng = createSeededRng(`${dateSeed}:${dayOfWeek}`);

  const seriesQueues = {};
  for (const [seriesKey, episodeList] of Object.entries(catalog.blocks)) {
    seriesQueues[seriesKey] = buildPrioritizedQueue(episodeList, priorHistoryIds, rng);
  }

  const windows = buildDayTimeWindows(programming);
  const slots = [];
  let accumulatedSeconds = 0;
  let lastSeriesKey = null;

  for (const windowSpec of windows) {
    const validSeriesKeys = resolveSeriesForBlock(catalog, programming, dayOfWeek, windowSpec.timeBlockKey);
    if (validSeriesKeys.length === 0) {
      continue;
    }

    if (accumulatedSeconds < windowSpec.startSeconds) {
      accumulatedSeconds = windowSpec.startSeconds;
    }

    let roundQueue = [];

    while (accumulatedSeconds < windowSpec.endSeconds) {
      if (roundQueue.length === 0) {
        roundQueue = shuffleWithRng(validSeriesKeys, rng);
        if (roundQueue.length > 1 && roundQueue[0] === lastSeriesKey) {
          const first = roundQueue.shift();
          roundQueue.push(first);
        }
      }

      const seriesKey = roundQueue.shift();
      if (!seriesQueues[seriesKey] || seriesQueues[seriesKey].length === 0) {
        seriesQueues[seriesKey] = buildPrioritizedQueue(catalog.blocks[seriesKey], priorHistoryIds, rng);
      }

      const episode = seriesQueues[seriesKey].shift();
      const startOffsetSeconds = accumulatedSeconds;
      const endOffsetSeconds = startOffsetSeconds + episode.durationSeconds;

      slots.push({
        slotIndex: slots.length,
        dayOfWeek,
        timeBlockKey: windowSpec.timeBlockKey,
        timeBlockLabel: windowSpec.timeBlockLabel,
        timeBlockWindow: windowSpec.timeBlockWindow,
        blockName: seriesKey,
        episode,
        startOffsetSeconds,
        endOffsetSeconds
      });

      accumulatedSeconds = endOffsetSeconds;
      lastSeriesKey = seriesKey;
    }
  }

  return {
    dateSeed,
    dayOfWeek,
    slots,
    totalDurationSeconds: accumulatedSeconds
  };
}

function resolveTuneOffset(rawOffsetSeconds, durationSeconds, overlayConfig, options = {}) {
  const config = overlayConfig || defaultOverlayConfig;
  const chance = Number.isFinite(config.midEpisodeStartChance) ? config.midEpisodeStartChance : 0.35;
  const minRemaining = Number.isFinite(config.minRemainingForMidStartSeconds) ? config.minRemainingForMidStartSeconds : 180;
  const maxRatio = Number.isFinite(config.maxMidStartRatio) ? config.maxMidStartRatio : 0.65;

  const isInsideSafeMidWindow = (
    rawOffsetSeconds >= 45 &&
    (durationSeconds - rawOffsetSeconds) >= minRemaining &&
    (rawOffsetSeconds / durationSeconds) <= maxRatio
  );

  if (options.forceMidStart && isInsideSafeMidWindow) {
    return { offsetSeconds: rawOffsetSeconds, startedMidEpisode: true };
  }

  if (options.forceStartFromBeginning || !isInsideSafeMidWindow || chance <= 0) {
    return { offsetSeconds: 0, startedMidEpisode: false };
  }

  const randomRoll = typeof options.randomFn === 'function' ? options.randomFn() : Math.random();
  if (randomRoll < chance) {
    return { offsetSeconds: rawOffsetSeconds, startedMidEpisode: true };
  }

  return { offsetSeconds: 0, startedMidEpisode: false };
}

function findNextUnwatchedIndex(slots, startIndex, watchedIds) {
  for (let step = 0; step < slots.length; step += 1) {
    const candidateIndex = (startIndex + step) % slots.length;
    if (!watchedIds.has(String(slots[candidateIndex].episode.id))) {
      return { index: candidateIndex, skippedCount: step };
    }
  }

  return { index: startIndex % slots.length, skippedCount: 0 };
}

function getCurrentProgram(now = new Date(), options = {}) {
  const catalog = options.catalog || loadCatalog(options.catalogPath || options.schedulePath);
  const baseTime = options.baseTime || catalog.baseTime;
  const anchorDate = resolveAnchorDate(baseTime, now);
  const dateSeed = options.dateSeed || formatLocalDateSeed(anchorDate);
  const dailySchedule = generateDailySchedule(catalog, dateSeed, options);
  const slots = dailySchedule.slots;
  const watchedTodayIds = options.watchedTodayIds || getWatchedTodayIds(dateSeed, options.historyPath);

  const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - anchorDate.getTime()) / 1000));
  const cyclePosition = elapsedSeconds % dailySchedule.totalDurationSeconds;

  let liveIndex = 0;
  let rawOffsetSeconds = 0;

  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index];
    if (cyclePosition >= slot.startOffsetSeconds && cyclePosition < slot.endOffsetSeconds) {
      liveIndex = index;
      rawOffsetSeconds = cyclePosition - slot.startOffsetSeconds;
      break;
    }
  }

  const picked = findNextUnwatchedIndex(slots, liveIndex, watchedTodayIds);
  const selectedSlot = slots[picked.index];
  const nextPicked = findNextUnwatchedIndex(slots, (picked.index + 1) % slots.length, watchedTodayIds);
  const nextSlot = slots[nextPicked.index];

  const resolvedStart = picked.skippedCount > 0
    ? { offsetSeconds: 0, startedMidEpisode: false }
    : resolveTuneOffset(rawOffsetSeconds, selectedSlot.episode.durationSeconds, catalog.overlayConfig, options);

  const offsetSeconds = resolvedStart.offsetSeconds;
  const remainingSeconds = Math.max(0, selectedSlot.episode.durationSeconds - offsetSeconds);

  return {
    dateSeed,
    dayOfWeek: selectedSlot.dayOfWeek,
    timeBlockKey: selectedSlot.timeBlockKey,
    timeBlockLabel: selectedSlot.timeBlockLabel,
    timeBlockWindow: selectedSlot.timeBlockWindow,
    slotIndex: selectedSlot.slotIndex,
    blockName: selectedSlot.blockName,
    current: selectedSlot.episode,
    next: nextSlot.episode,
    rawOffsetSeconds: picked.skippedCount > 0 ? 0 : rawOffsetSeconds,
    offsetSeconds,
    startedMidEpisode: resolvedStart.startedMidEpisode,
    skippedWatchedCount: picked.skippedCount,
    remainingSeconds,
    startOffsetSeconds: selectedSlot.startOffsetSeconds,
    endOffsetSeconds: selectedSlot.endOffsetSeconds,
    totalDurationSeconds: dailySchedule.totalDurationSeconds,
    overlayConfig: catalog.overlayConfig,
    sourcePath: catalog.sourcePath,
    validEpisodeCount: catalog.validEpisodeCount,
    placeholderEpisodeCount: catalog.placeholderEpisodeCount
  };
}

function getNextProgram(currentReference, now = new Date(), options = {}) {
  const catalog = options.catalog || loadCatalog(options.catalogPath || options.schedulePath);
  const baseTime = options.baseTime || catalog.baseTime;
  const anchorDate = resolveAnchorDate(baseTime, now);
  const dateSeed = (currentReference && currentReference.dateSeed) || options.dateSeed || formatLocalDateSeed(anchorDate);
  const dailySchedule = generateDailySchedule(catalog, dateSeed, options);
  const slots = dailySchedule.slots;
  const watchedTodayIds = options.watchedTodayIds || getWatchedTodayIds(dateSeed, options.historyPath);

  let currentSlotIndex = -1;
  if (typeof currentReference === 'object' && currentReference !== null && Number.isInteger(currentReference.slotIndex)) {
    currentSlotIndex = currentReference.slotIndex;
  } else {
    const targetEpisodeId = typeof currentReference === 'string'
      ? currentReference
      : (currentReference && currentReference.episodeId);
    currentSlotIndex = slots.findIndex((slot) => slot.episode.id === targetEpisodeId);
  }

  if (currentSlotIndex === -1) {
    return getCurrentProgram(now, options);
  }

  const nextPicked = findNextUnwatchedIndex(slots, (currentSlotIndex + 1) % slots.length, watchedTodayIds);
  const afterNextPicked = findNextUnwatchedIndex(slots, (nextPicked.index + 1) % slots.length, watchedTodayIds);
  const nextSlot = slots[nextPicked.index];
  const afterNextSlot = slots[afterNextPicked.index];

  return {
    dateSeed,
    dayOfWeek: nextSlot.dayOfWeek,
    timeBlockKey: nextSlot.timeBlockKey,
    timeBlockLabel: nextSlot.timeBlockLabel,
    timeBlockWindow: nextSlot.timeBlockWindow,
    slotIndex: nextSlot.slotIndex,
    blockName: nextSlot.blockName,
    current: nextSlot.episode,
    next: afterNextSlot.episode,
    rawOffsetSeconds: 0,
    offsetSeconds: 0,
    startedMidEpisode: false,
    skippedWatchedCount: nextPicked.skippedCount,
    remainingSeconds: nextSlot.episode.durationSeconds,
    startOffsetSeconds: nextSlot.startOffsetSeconds,
    endOffsetSeconds: nextSlot.endOffsetSeconds,
    totalDurationSeconds: dailySchedule.totalDurationSeconds,
    overlayConfig: catalog.overlayConfig,
    sourcePath: catalog.sourcePath,
    validEpisodeCount: catalog.validEpisodeCount,
    placeholderEpisodeCount: catalog.placeholderEpisodeCount
  };
}

function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function toCamelCaseKey(text) {
  const words = sanitizeText(text)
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

function updateEpisodeDuration(episodeUrl, actualDurationSeconds, options = {}) {
  const targetPath = options.catalogPath || defaultCatalogPath;
  const roundedDuration = Math.round(Number(actualDurationSeconds));
  if (!Number.isFinite(roundedDuration) || roundedDuration < 120 || roundedDuration > 14400) {
    return false;
  }

  if (!fs.existsSync(targetPath)) {
    return false;
  }

  const normalizedTarget = normalizeWatchUrl(episodeUrl);
  if (!normalizedTarget) {
    return false;
  }

  const parsed = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  if (!parsed || !parsed.blocks || typeof parsed.blocks !== 'object') {
    return false;
  }

  let didUpdate = false;
  for (const episodeList of Object.values(parsed.blocks)) {
    if (!Array.isArray(episodeList)) {
      continue;
    }

    for (const episode of episodeList) {
      if (normalizeWatchUrl(episode.url) === normalizedTarget) {
        if (Math.abs((Number(episode.durationSeconds) || 0) - roundedDuration) >= 30) {
          episode.durationSeconds = roundedDuration;
          didUpdate = true;
        }
      }
    }
  }

  if (didUpdate) {
    fs.writeFileSync(targetPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
  }

  return didUpdate;
}

function mergeEpisodesIntoCatalog(payload, options = {}) {
  const targetPath = options.catalogPath || defaultCatalogPath;
  const incomingEpisodes = Array.isArray(payload && payload.episodes) ? payload.episodes : [];
  const rawShowTitleInput = sanitizeText((payload && payload.showTitle) || '') || 'Serie Max';
  const rawBlockKey = toCamelCaseKey((payload && payload.blockKey) || rawShowTitleInput);
  const aliasMatch = knownSeriesAliases[rawBlockKey];
  const blockKey = aliasMatch ? aliasMatch.key : rawBlockKey;
  const rawShowTitle = aliasMatch ? aliasMatch.showTitle : rawShowTitleInput;
  const fallbackDurationSeconds = aliasMatch ? aliasMatch.durationSeconds : 660;

  const validIncoming = incomingEpisodes.filter((episode) => (
    episode &&
    typeof episode.url === 'string' &&
    !isPlaceholderUrl(episode.url)
  ));

  if (validIncoming.length === 0) {
    return {
      blockKey,
      showTitle: rawShowTitle,
      addedCount: 0,
      skippedCount: 0,
      removedPlaceholdersCount: 0,
      totalInBlock: 0,
      catalogPath: targetPath
    };
  }

  let catalogData = {
    baseTime: '00:00:00',
    overlayConfig: { ...defaultOverlayConfig },
    blocks: {}
  };

  if (fs.existsSync(targetPath)) {
    const parsed = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
    catalogData = {
      baseTime: parsed.baseTime || '00:00:00',
      overlayConfig: {
        ...defaultOverlayConfig,
        ...(parsed.overlayConfig || {})
      },
      blocks: parsed.blocks && typeof parsed.blocks === 'object' ? { ...parsed.blocks } : {}
    };
  }

  let removedPlaceholdersCount = 0;
  const cleanedBlocks = {};

  for (const [existingKey, episodeList] of Object.entries(catalogData.blocks)) {
    if (!Array.isArray(episodeList)) {
      continue;
    }

    const realEpisodes = episodeList.filter((episode) => {
      const isFake = !episode || isPlaceholderUrl(episode.url);
      if (isFake) {
        removedPlaceholdersCount += 1;
      }
      return !isFake;
    });

    if (realEpisodes.length > 0) {
      cleanedBlocks[existingKey] = realEpisodes;
    }
  }

  const existingUrls = new Set();
  const existingIds = new Set();

  for (const episodeList of Object.values(cleanedBlocks)) {
    for (const episode of episodeList) {
      existingUrls.add(normalizeWatchUrl(episode.url));
      if (episode.id) {
        existingIds.add(String(episode.id));
      }
    }
  }

  if (!cleanedBlocks[blockKey]) {
    cleanedBlocks[blockKey] = [];
  }

  const targetBlock = cleanedBlocks[blockKey];
  let nextSequence = targetBlock.length + 1;

  for (const episode of targetBlock) {
    const match = String(episode.id || '').match(new RegExp(`^${blockKey}-(\\d+)$`));
    if (match) {
      nextSequence = Math.max(nextSequence, Number(match[1]) + 1);
    }
  }

  let addedCount = 0;
  let skippedCount = 0;

  for (const rawEpisode of validIncoming) {
    const normalizedUrl = normalizeWatchUrl(rawEpisode.url);
    const incomingId = rawEpisode.id ? String(rawEpisode.id) : '';

    if (!normalizedUrl || existingUrls.has(normalizedUrl)) {
      skippedCount += 1;
      continue;
    }

    let finalId = incomingId && !existingIds.has(incomingId)
      ? incomingId
      : `${blockKey}-${String(nextSequence).padStart(3, '0')}`;

    while (existingIds.has(finalId)) {
      nextSequence += 1;
      finalId = `${blockKey}-${String(nextSequence).padStart(3, '0')}`;
    }

    nextSequence += 1;

    const incomingDuration = Number(rawEpisode.durationSeconds);
    const resolvedDuration = Number.isFinite(incomingDuration) && incomingDuration > 0 && incomingDuration !== 660
      ? Math.round(incomingDuration)
      : fallbackDurationSeconds;

    const cleanEpisode = {
      id: finalId,
      showTitle: aliasMatch ? aliasMatch.showTitle : (sanitizeText(rawEpisode.showTitle || rawShowTitle) || rawShowTitle),
      episodeTitle: sanitizeText(rawEpisode.episodeTitle || `Episodio ${targetBlock.length + 1}`),
      url: sanitizeText(rawEpisode.url),
      durationSeconds: resolvedDuration
    };

    targetBlock.push(cleanEpisode);
    existingUrls.add(normalizedUrl);
    existingIds.add(finalId);
    addedCount += 1;
  }

  if (addedCount > 0 || removedPlaceholdersCount > 0) {
    catalogData.blocks = cleanedBlocks;
    fs.writeFileSync(targetPath, `${JSON.stringify(catalogData, null, 2)}\n`, 'utf8');
  }

  return {
    blockKey,
    showTitle: rawShowTitle,
    addedCount,
    skippedCount,
    removedPlaceholdersCount,
    totalInBlock: targetBlock.length,
    catalogPath: targetPath
  };
}

module.exports = {
  defaultOverlayConfig,
  sanitizeText,
  formatLocalDateSeed,
  getWeekdayKey,
  normalizeWatchUrl,
  getPlaceholderReason,
  isPlaceholderUrl,
  loadCatalog,
  loadSchedule: loadCatalog,
  loadProgramming,
  loadHistory,
  getPriorHistoryIds,
  getWatchedTodayIds,
  recordEpisodeInHistory,
  markEpisodeWatchedToday,
  findEpisodeByUrl,
  generateDailySchedule,
  resolveTuneOffset,
  getCurrentProgram,
  getNextProgram,
  mergeEpisodesIntoCatalog,
  updateEpisodeDuration,
  toCamelCaseKey,
  formatTime
};
