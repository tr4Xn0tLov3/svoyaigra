const getFrameKey = (question) => String(question?.frameId || question?.image || '')
  .trim().replace(/\\/g, '/').replace(/[?#].*$/, '').toLowerCase();

export function selectUniqueImageQuestions(pool, count, usedFrameKeys = new Set(), random = Math.random) {
  const questions = Array.isArray(pool) ? pool : [];

  // 1. Кадры, которых ещё не было в этой партии — приоритет.
  const seen = new Set();
  const fresh = [];
  for (const question of questions) {
    const frameKey = getFrameKey(question);
    if (!frameKey || seen.has(frameKey) || usedFrameKeys.has(frameKey)) continue;
    seen.add(frameKey);
    fresh.push(question);
  }
  shuffle(fresh, random);

  // 2. Пул темы может быть короче, чем нужно (в friends-party тема
  //    «Блокбастеры по кадру» после дедупликации даёт 4 кадра на 5 слотов).
  //    Раньше это бросало исключение и валило подготовку пака у ведущего.
  //    Теперь добираем из текущего пака, а повтор кадра — меньшая беда, чем
  //    упавший старт игры.
  const selected = fresh.slice(0, count);
  if (selected.length < count) {
    const taken = new Set(selected.map(getFrameKey));
    const repeats = [];
    for (const question of questions) {
      const frameKey = getFrameKey(question);
      if (!frameKey || taken.has(frameKey)) continue;
      taken.add(frameKey); // по одному повтору на кадр, чтобы не дублировать дважды
      repeats.push(question);
    }
    shuffle(repeats, random);
    selected.push(...repeats.slice(0, count - selected.length));
  }

  for (const question of selected) usedFrameKeys.add(getFrameKey(question));
  return selected;
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}
