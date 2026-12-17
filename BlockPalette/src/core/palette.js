import { PRESET_PALETTES } from '../data/palettes.js';

const EXCLUDED_BLOCK_TYPE = /_(?:stairs?|slabs?|fences?|fence_gate|walls?)$/;
const COMMENT_LINE = /^(?:#|\/\/)/;
// Curated bridges fill missing result slots only after a prompt matches a theme.
const RELATED_THEME_IDS = {
  'mossy-cabin': ['jungle-ruins', 'autumn-lodge'],
  'sunbaked-outpost': ['autumn-lodge', 'field-notes'],
  'bluewater-harbor': ['frostline', 'quiet-modern'],
  frostline: ['bluewater-harbor', 'quiet-modern'],
  'cherry-courtyard': ['quiet-modern', 'mossy-cabin'],
  'basalt-furnace': ['deep-slate-mine', 'quiet-modern'],
  'deep-slate-mine': ['basalt-furnace', 'quiet-modern'],
  'quiet-modern': ['frostline', 'cherry-courtyard'],
  'autumn-lodge': ['mossy-cabin', 'sunbaked-outpost'],
  'jungle-ruins': ['mossy-cabin', 'bluewater-harbor'],
  'field-notes': ['mossy-cabin', 'quiet-modern'],
};

export function tokenizeBlockList(text = '') {
  return String(text)
    .split(/[\r\n,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function normalizeBlockId(value = '') {
  let id = String(value).trim();
  if (!id || COMMENT_LINE.test(id)) return '';

  id = id
    .replace(/\[[^\]]*\]/g, '')
    .replace(/^\s*(?:[-*•▪·]+|\d+[.)])\s*/u, '')
    .replace(/^[\s\[\{\("'`]+|[\s\]\}\)"'`,]+$/g, '')
    .replace(/\s+(?:x|×)\s*\d+$/i, '')
    .trim();

  if (id.toLowerCase().startsWith('minecraft:')) {
    id = id.slice('minecraft:'.length);
  }

  return id
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_:]/g, '')
    .replace(/^_+|_+$/g, '');
}

export function parsePromptExclusions(prompt = '') {
  const excludedBlockIds = new Set();
  const cleanedPrompt = String(prompt).replace(
    /\bexclude\s+([\s\S]+?)\s+from\s+(?:the\s+)?palette\b/gi,
    (_directive, blockNames) => {
      for (const blockName of blockNames.split(/[,;]|\b(?:and|or)\b/gi)) {
        const blockId = normalizeBlockId(blockName);
        if (blockId) excludedBlockIds.add(blockId);
      }
      return ' ';
    },
  );

  return {
    prompt: cleanedPrompt
      .replace(/\s+/g, ' ')
      .replace(/^[,.;\s]+|[,.;\s]+$/g, ''),
    excludedBlockIds: [...excludedBlockIds],
  };
}

export function formatBlockName(id = '') {
  const smallWords = new Set(['and', 'of']);
  return String(id)
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (lower === 'tnt') return 'TNT';
      if (lower === 'redstone') return 'Redstone';
      if (lower === 'deepslate') return 'Deepslate';
      if (index > 0 && smallWords.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function parseBlockList(text, catalog) {
  const byId = new Map(catalog.map((block) => [block.id, block]));
  const seen = new Set();
  const recognized = [];
  const unknown = [];
  const excluded = [];
  let duplicates = 0;

  for (const source of tokenizeBlockList(text)) {
    const id = normalizeBlockId(source);
    if (!id) continue;

    if (EXCLUDED_BLOCK_TYPE.test(id)) {
      excluded.push(source);
      continue;
    }

    if (!byId.has(id)) {
      unknown.push(source);
      continue;
    }

    if (seen.has(id)) {
      duplicates += 1;
      continue;
    }

    seen.add(id);
    recognized.push(byId.get(id));
  }

  return { recognized, unknown, excluded, duplicates };
}

export function removeBlockFromList(text, blockId) {
  return tokenizeBlockList(text)
    .filter((source) => normalizeBlockId(source) !== blockId)
    .join('\n');
}

export function getGridColumns(count, maxColumns = 6) {
  const amount = Math.max(0, Math.floor(Number(count) || 0));
  if (amount === 0) return 0;
  return Math.min(maxColumns, Math.ceil(Math.sqrt(amount)));
}

function normalizePrompt(prompt) {
  return String(prompt)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function includesPhrase(prompt, phrase) {
  const needle = normalizePrompt(phrase);
  return needle.length > 0 && ` ${prompt} `.includes(` ${needle} `);
}

function blendBlockIds(primaryBlocks, companionBlocks, limit = 20) {
  const primary = [...new Set(primaryBlocks)];
  const primaryIds = new Set(primary);
  const companion = [...new Set(companionBlocks)].filter((blockId) => !primaryIds.has(blockId));
  const blended = [];
  let primaryIndex = 0;
  let companionIndex = 0;

  while (blended.length < limit && (primaryIndex < primary.length || companionIndex < companion.length)) {
    const useCompanion = (blended.length + 1) % 3 === 0 && companionIndex < companion.length;
    const blockId = useCompanion
      ? companion[companionIndex++]
      : (primary[primaryIndex++] ?? companion[companionIndex++]);
    if (blockId && !blended.includes(blockId)) blended.push(blockId);
  }

  return blended.slice(0, limit);
}

function makeRelatedSuggestion(primary, companion) {
  return {
    id: `${primary.id}--${companion.id}`,
    name: `${primary.name} + ${companion.name}`,
    description: `A related mix led by ${primary.name}, with hints of ${companion.name} materials.`,
    blocks: blendBlockIds(primary.blocks, companion.blocks),
    score: primary.score,
    matchedKeywords: primary.matchedKeywords,
    sourceThemeId: primary.id,
    companionThemeId: companion.id,
    isRelatedBlend: true,
  };
}

function resolveExcludedBlockIds(excludedBlockIds, themes) {
  const themeBlockIds = new Set(themes.flatMap((theme) => theme.blocks));
  return new Set(excludedBlockIds.map((blockId) => {
    if (themeBlockIds.has(blockId)) return blockId;
    const withoutGenericSuffix = blockId.replace(/_block$/, '');
    return withoutGenericSuffix !== blockId && themeBlockIds.has(withoutGenericSuffix)
      ? withoutGenericSuffix
      : blockId;
  }));
}

function finalizeSuggestion(theme, excludedBlockIds) {
  const { originalIndex: _originalIndex, ...suggestion } = theme;
  if (excludedBlockIds.size === 0) return suggestion;
  return {
    ...suggestion,
    blocks: suggestion.blocks.filter((blockId) => !excludedBlockIds.has(blockId)),
  };
}

export function suggestPalettes(prompt, themes = PRESET_PALETTES, limit = 3) {
  const { prompt: positivePrompt, excludedBlockIds: requestedExclusions } = parsePromptExclusions(prompt);
  const cleaned = normalizePrompt(positivePrompt);
  if (!cleaned) return [];

  const excludedBlockIds = resolveExcludedBlockIds(requestedExclusions, themes);
  const maxResults = Math.max(1, Math.floor(Number(limit) || 1));
  const ranked = themes
    .map((theme, index) => {
      const matches = theme.keywords.filter((keyword) => includesPhrase(cleaned, keyword));
      return { ...theme, score: matches.length, matchedKeywords: matches, originalIndex: index };
    })
    .sort((a, b) => b.score - a.score || a.originalIndex - b.originalIndex);
  const matching = ranked.filter((theme) => theme.score > 0);
  if (matching.length === 0) return [];

  const results = matching.slice(0, maxResults);
  if (results.length === maxResults) {
    return results.map((theme) => finalizeSuggestion(theme, excludedBlockIds));
  }

  const themesById = new Map(themes.map((theme) => [theme.id, theme]));
  const blendedPairs = new Set();
  const appendBlend = (primary, companion) => {
    if (!companion || primary.id === companion.id || results.length >= maxResults) return;
    const pair = [primary.id, companion.id].sort().join('::');
    if (blendedPairs.has(pair)) return;
    blendedPairs.add(pair);
    results.push(makeRelatedSuggestion(primary, companion));
  };

  if (matching.length > 1) appendBlend(matching[0], matching[1]);
  for (const primary of matching) {
    for (const companionId of RELATED_THEME_IDS[primary.id] || []) {
      appendBlend(primary, themesById.get(companionId));
      if (results.length >= maxResults) break;
    }
    if (results.length >= maxResults) break;
  }

  return results.slice(0, maxResults).map((theme) => finalizeSuggestion(theme, excludedBlockIds));
}
