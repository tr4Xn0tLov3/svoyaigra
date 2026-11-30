const getFrameKey = (question) => String(question?.frameId || question?.image || '')
  .trim().replace(/\\/g, '/').replace(/[?#].*$/, '').toLowerCase();

export function selectUniqueImageQuestions(pool, count, usedFrameKeys = new Set(), random = Math.random) {
  const seen = new Set();
  const candidates = [];
  for (const question of Array.isArray(pool) ? pool : []) {
    const frameKey = getFrameKey(question);
    if (!frameKey || seen.has(frameKey) || usedFrameKeys.has(frameKey)) continue;
    seen.add(frameKey);
    candidates.push(question);
  }
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  if (candidates.length < count) {
    throw new Error(`Для категории нужно ${count} разных кадров, но доступно только ${candidates.length}.`);
  }
  const selected = candidates.slice(0, count);
  for (const question of selected) usedFrameKeys.add(getFrameKey(question));
  return selected;
}
