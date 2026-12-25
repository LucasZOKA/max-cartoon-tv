(() => {
  const defaultDurationSeconds = 660;

  function toCamelCase(text) {
    const cleaned = String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (cleaned.length === 0) {
      return 'serieDesconhecida';
    }

    return cleaned
      .map((word, index) => {
        const lower = word.toLowerCase();
        return index === 0 ? lower : `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
      })
      .join('');
  }

  function normalizeWatchUrl(href) {
    try {
      const parsed = new URL(href, window.location.origin);
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    } catch (_error) {
      return null;
    }
  }

  function extractShowTitle() {
    const heading = document.querySelector('h1');
    if (heading && heading.textContent.trim().length > 1) {
      return heading.textContent.trim();
    }

    const heroLogo = document.querySelector('img[data-testid*="logo" i], img[class*="Logo"], header img[alt]');
    if (heroLogo && heroLogo.alt && heroLogo.alt.trim().length > 1) {
      return heroLogo.alt.trim();
    }

    const ogTitle = document.querySelector('meta[property="og:title"]');
    const rawTitle = (ogTitle && ogTitle.content) || document.title || 'Serie Max';

    return rawTitle
      .replace(/\s*[-|•]\s*(Max|HBO Max).*$/i, '')
      .replace(/^(Assistir|Watch)\s+/i, '')
      .trim() || 'Serie Max';
  }

  function parseDurationSeconds(text) {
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

  function cleanEpisodeTitle(rawText, fallbackIndex) {
    if (!rawText) {
      return `Episodio ${fallbackIndex}`;
    }

    const lines = rawText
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
      .replace(/\s*\b\d+\s*(?:min(?:utos?)?|m)\b.*$/i, '')
      .replace(/^(Assistir|Watch)\s+/i, '')
      .trim();

    return cleaned || `Episodio ${fallbackIndex}`;
  }

  function extractCardData(anchorElement, fallbackIndex) {
    const cardContainer = anchorElement.closest(
      'article, li, [role="listitem"], [data-testid*="episode" i], [data-testid*="tile" i], [data-testid*="card" i]'
    ) || anchorElement.parentElement || anchorElement;

    const titleNode = cardContainer.querySelector(
      '[data-testid*="title" i], h2, h3, h4, [class*="Title"], [class*="EpisodeName"]'
    );

    const ariaLabel = anchorElement.getAttribute('aria-label') || '';
    const fullCardText = cardContainer.innerText || anchorElement.innerText || ariaLabel;
    const rawTitleText = (titleNode && titleNode.textContent) || ariaLabel || fullCardText;

    return {
      episodeTitle: cleanEpisodeTitle(rawTitleText, fallbackIndex),
      durationSeconds: parseDurationSeconds(fullCardText),
      score: titleNode ? 2 : (ariaLabel.length > 8 ? 1 : 0)
    };
  }

  // Le apenas links ja renderizados no DOM atual sem disparar requisicoes externas
  const anchors = Array.from(document.querySelectorAll('a[href*="/video/watch/"], a[href*="/watch/"]'));
  const showTitle = extractShowTitle();
  const blockKey = toCamelCase(showTitle);
  const episodesByUrl = new Map();

  for (const anchor of anchors) {
    const normalizedUrl = normalizeWatchUrl(anchor.getAttribute('href'));
    if (!normalizedUrl) {
      continue;
    }

    const candidate = extractCardData(anchor, episodesByUrl.size + 1);
    const existing = episodesByUrl.get(normalizedUrl);

    if (!existing || candidate.score > existing.score) {
      episodesByUrl.set(normalizedUrl, {
        url: normalizedUrl,
        ...candidate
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

  if (episodes.length === 0) {
    console.warn('[Cartoon TV] Nenhum episodio encontrado no DOM atual. Role a lista da temporada para renderizar os cards e tente novamente.');
    return;
  }

  const outputObject = { [blockKey]: episodes };
  const formattedJson = JSON.stringify(outputObject, null, 2);

  console.table(episodes.map(({ id, episodeTitle, durationSeconds, url }) => ({
    id,
    episodeTitle,
    durationSeconds,
    url
  })));

  if (typeof copy === 'function') {
    copy(formattedJson);
    console.log(`[Cartoon TV] ${episodes.length} episodios de "${showTitle}" copiados para a area de transferencia (bloco "${blockKey}").`);
  } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(formattedJson)
      .then(() => {
        console.log(`[Cartoon TV] ${episodes.length} episodios de "${showTitle}" copiados para a area de transferencia (bloco "${blockKey}").`);
      })
      .catch(() => {
        console.log('[Cartoon TV] Copie o JSON abaixo manualmente:\n', formattedJson);
      });
  } else {
    console.log('[Cartoon TV] Copie o JSON abaixo manualmente:\n', formattedJson);
  }
})();
