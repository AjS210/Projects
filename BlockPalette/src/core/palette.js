import { PRESET_PALETTES } from '../data/palettes.js';

const EXCLUDED_BLOCK_TYPE = /_(?:stairs?|slabs?|fences?|fence_gate|walls?)$/;
const COMMENT_LINE = /^(?:#|\/\/)/;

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

export function suggestPalettes(prompt, themes = PRESET_PALETTES, limit = 3) {
  const cleaned = normalizePrompt(prompt);
  if (!cleaned) return [];

  const ranked = themes
    .map((theme, index) => {
      const matches = theme.keywords.filter((keyword) => includesPhrase(cleaned, keyword));
      return { ...theme, score: matches.length, matchedKeywords: matches, originalIndex: index };
    })
    .sort((a, b) => b.score - a.score || a.originalIndex - b.originalIndex);

  const matching = ranked.filter((theme) => theme.score > 0);
  let source = ranked;
  if (matching.length === 0) {
    const fallbackOrder = ['field-notes', 'mossy-cabin', 'quiet-modern'];
    const preferred = fallbackOrder.map((id) => ranked.find((theme) => theme.id === id)).filter(Boolean);
    source = [...preferred, ...ranked.filter((theme) => !fallbackOrder.includes(theme.id))];
  }

  return source
    .slice(0, Math.max(1, limit))
    .map(({ originalIndex: _originalIndex, ...theme }) => theme);
}
