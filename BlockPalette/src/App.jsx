import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Box,
  Check,
  Copy,
  Download,
  FileText,
  Leaf,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import BlockArt from './components/BlockArt.jsx';
import catalog from './data/catalog.json';
import { PRESET_PALETTES, PROMPT_EXAMPLES } from './data/palettes.js';
import { formatBlockName, getGridColumns, parseBlockList, parsePromptExclusions, removeBlockFromList, suggestPalettes } from './core/palette.js';

const STORAGE_KEY = 'blockpalette.studio.v1';
const STARTER = PRESET_PALETTES.find((palette) => palette.id === 'mossy-cabin');
const CATEGORY_LABELS = [
  ['all', 'All'],
  ['wood', 'Wood'],
  ['stone', 'Stone'],
  ['nature', 'Nature'],
  ['earth', 'Earth'],
  ['color', 'Color'],
  ['ore', 'Ore'],
  ['utility', 'Utility'],
];
const POPULAR_IDS = ['stone', 'oak_planks', 'grass_block', 'spruce_planks', 'cobblestone', 'moss_block', 'deepslate', 'quartz_block', 'birch_planks', 'dirt', 'white_concrete', 'bricks'];
const CATALOG_BY_ID = new Map(catalog.map((block) => [block.id, block]));

function readSavedState() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved.rawList === 'string') {
      return {
        rawList: saved.rawList,
        blockCount: Math.min(20, Math.max(6, Number(saved.blockCount) || 9)),
        title: typeof saved.title === 'string' ? saved.title : 'Custom mix',
        kind: typeof saved.kind === 'string' ? saved.kind : 'YOUR LIST',
      };
    }
  } catch {
    // A disabled or malformed browser-storage entry should never block the app.
  }

  return {
    rawList: STARTER.blocks.join('\n'),
    blockCount: 9,
    title: STARTER.name,
    kind: 'STARTER PALETTE',
  };
}

function usePaletteState() {
  const [saved] = useState(readSavedState);
  const [rawList, setRawList] = useState(saved.rawList);
  const [blockCount, setBlockCount] = useState(saved.blockCount);
  const [title, setTitle] = useState(saved.title);
  const [kind, setKind] = useState(saved.kind);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ rawList, blockCount, title, kind }));
    } catch {
      // The palette remains usable when storage is full or unavailable.
    }
  }, [rawList, blockCount, title, kind]);

  return { rawList, setRawList, blockCount, setBlockCount, title, setTitle, kind, setKind };
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 36 36" role="presentation">
        <path d="M18 3 32 10.4v15.2L18 33 4 25.6V10.4L18 3Z" fill="#e8be77" />
        <path d="M18 3 32 10.4 18 18 4 10.4 18 3Z" fill="#f5d391" />
        <path d="M4 10.4 18 18v15L4 25.6V10.4Z" fill="#94ad76" />
        <path d="M18 18 32 10.4v15.2L18 33V18Z" fill="#55735a" />
        <path d="m18 3 14 7.4L18 18 4 10.4 18 3Z" fill="none" stroke="#263b2e" strokeWidth="1.35" strokeLinejoin="round" />
        <path d="M4 10.4v15.2L18 33l14-7.4V10.4" fill="none" stroke="#263b2e" strokeWidth="1.35" strokeLinejoin="round" />
        <path d="M18 18v15" fill="none" stroke="#263b2e" strokeWidth="1.35" />
      </svg>
    </span>
  );
}

function Header({ onReset }) {
  return (
    <header className="topbar">
      <a className="brand" href="#top" aria-label="Block Palette home">
        <BrandMark />
        <span className="brand-name">BLOCK<span>PALETTE</span></span>
      </a>
      <div className="topbar-meta">
        <span className="vanilla-chip"><span className="vanilla-dot" /> VANILLA JAVA · 26.1</span>
        <span className="topbar-divider" aria-hidden="true" />
        <button className="topbar-reset" type="button" onClick={onReset}>
          <RotateCcw size={14} strokeWidth={1.8} />
          <span>Reset palette</span>
        </button>
      </div>
    </header>
  );
}

function BlockTile({ block, onRemove }) {
  const name = formatBlockName(block.id);
  return (
    <div className="block-tile" role="listitem">
      <span className="block-tile__visual" aria-hidden="true"><BlockArt block={block} /></span>
      {onRemove && (
        <button
          className="block-tile__remove"
          type="button"
          aria-label={`Remove ${name} from palette`}
          title={`Remove ${name}`}
          onClick={() => onRemove(block.id)}
        >
          <X size={13} strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
}

function PaletteBlockList({ blocks }) {
  return (
    <section className="palette-block-list" aria-labelledby="palette-block-list-heading">
      <h3 className="palette-block-list__heading" id="palette-block-list-heading">
        Blocks in mix <span>{blocks.length}</span>
      </h3>
      <ul className="palette-block-list__items">
        {blocks.map((block, index) => (
          <li className="palette-block-list__item" key={block.id}>
            <span className="palette-block-list__index">{String(index + 1).padStart(2, '0')}</span>
            <span>{formatBlockName(block.id)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PaletteCanvas({ blocks, columns, title, kind, totalMatches, blockCount, onRemove, onCopy, onDownload, onClear }) {
  return (
    <section className="panel palette-panel" aria-labelledby="palette-heading">
      <div className="palette-panel__topline">
        <span className="section-index"><span>02</span> YOUR PALETTE</span>
        <span className="palette-kind"><span className="pulse-dot" />{kind}</span>
      </div>
      <div className="palette-panel__heading-row">
        <div>
          <h2 id="palette-heading">{title || 'Untitled palette'}</h2>
          <p className="palette-subtitle">{totalMatches > blockCount
            ? `${totalMatches} matches in your list · showing the first ${blockCount}`
            : `${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'} in view · ${blockCount} selected slots`}</p>
        </div>
        <div className="palette-number" aria-label={`${blocks.length} blocks shown`}>
          <span>{String(blocks.length).padStart(2, '0')}</span>
          <small>IN VIEW</small>
        </div>
      </div>

      {blocks.length > 0 ? (
        <>
          <div className="palette-grid-wrap">
            <div
              className="palette-grid"
              role="list"
              style={{ '--grid-columns': columns }}
              aria-label={`Palette block grid, ${columns} columns`}
            >
              {blocks.map((block) => (
                <BlockTile key={block.id} block={block} onRemove={onRemove} />
              ))}
            </div>
          </div>
          <PaletteBlockList blocks={blocks} />
          <div className="palette-panel__footer">
            <div className="grid-note">
              <span className="grid-note__icon"><Box size={15} strokeWidth={1.8} /></span>
              <span><strong>{columns} wide</strong><small>packed automatically · max 6</small></span>
            </div>
            <div className="palette-actions">
              <button className="button button--quiet" type="button" onClick={onClear}>
                <X size={15} />
                <span>Clear</span>
              </button>
              <button className="button button--quiet" type="button" onClick={onDownload}>
                <Download size={15} />
                <span>Export</span>
              </button>
              <button className="button button--dark" type="button" onClick={onCopy}>
                <Copy size={15} />
                <span>Copy IDs</span>
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="palette-empty">
          <span className="palette-empty__icon"><Box size={25} strokeWidth={1.5} /></span>
          <h3>Your palette is ready for blocks.</h3>
          <p>Paste a list, choose a local idea, or add blocks from the vanilla library below.</p>
        </div>
      )}
    </section>
  );
}

function PaletteSize({ value, onChange, matchCount, visibleCount }) {
  const progress = ((value - 6) / 14) * 100;
  return (
    <section className="panel size-panel" aria-labelledby="size-heading">
      <div className="panel-heading-row">
        <div>
          <span className="section-index"><span>01</span> PALETTE SIZE</span>
          <h2 id="size-heading">Set your block count</h2>
        </div>
        <div className="size-value" aria-live="polite">
          <strong>{String(value).padStart(2, '0')}</strong>
          <span>BLOCKS</span>
        </div>
      </div>
      <div className="range-row">
        <span>6</span>
        <input
          type="range"
          min="6"
          max="20"
          step="1"
          value={value}
          aria-label="Number of blocks in the palette, from 6 to 20"
          style={{ '--range-progress': `${progress}%` }}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span>20</span>
      </div>
      <div className="size-footnote">
        <span>Showing <strong>{visibleCount}</strong> of <strong>{value}</strong> selected</span>
        <span className="size-footnote__matches">{matchCount} match{matchCount === 1 ? '' : 'es'} in list</span>
      </div>
    </section>
  );
}

function SuggestionCard({ palette, blockCount, isSelected, onChoose }) {
  const sampleBlocks = palette.blocks.slice(0, blockCount).map((id) => CATALOG_BY_ID.get(id)).filter(Boolean);
  const keywords = palette.matchedKeywords || [];

  function handleKeyDown(event) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onChoose(palette);
    }
  }

  return (
    <article
      className={`suggestion-card${isSelected ? ' suggestion-card--selected' : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={`Select ${palette.name}, ${sampleBlocks.length} block palette`}
      onClick={() => onChoose(palette)}
      onKeyDown={handleKeyDown}
    >
      <div className="suggestion-card__copy">
        <div className="suggestion-card__meta">
          <span className="match-label">MATCH{palette.score > 1 ? ` · ${palette.score}` : ''}</span>
          {keywords.length > 0 && <span className="suggestion-card__keywords">{keywords.slice(0, 2).join(' · ')}</span>}
        </div>
        <h3>{palette.name}</h3>
        <p>{palette.description}</p>
        <div className="suggestion-card__bottom">
          <div
            className="suggestion-samples"
            role="img"
            aria-label={`${sampleBlocks.length} block texture preview`}
            style={{ '--sample-columns': Math.min(10, sampleBlocks.length) }}
          >
            {sampleBlocks.map((block) => <BlockArt key={block.id} block={block} className="block-art--tiny" />)}
          </div>
          <span className="suggestion-card__status">
            {isSelected ? <><Check size={12} /> IN YOUR PALETTE</> : `${sampleBlocks.length} BLOCKS`}
          </span>
        </div>
      </div>
    </article>
  );
}

function PromptPanel({ prompt, setPrompt, blockCount, suggestions, selectedSuggestionId, suggestionQuery, promptNote, onSuggest, onChoose }) {
  function submit(event) {
    event.preventDefault();
    onSuggest(prompt);
  }

  return (
    <section className="panel prompt-panel" aria-labelledby="prompt-heading">
      <div className="prompt-panel__heading">
        <div>
          <span className="section-index"><span>03</span> START WITH A MOOD</span>
          <h2 id="prompt-heading">Describe your build</h2>
        </div>
        <span className="local-badge"><Sparkles size={12} /> LOCAL</span>
      </div>
      <p className="panel-description">Describe a place, style, or color; add “Exclude stone from palette” to omit a block. Matching stays local.</p>
      <form className="prompt-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="palette-prompt">Describe a place, style, or color</label>
        <textarea
          id="palette-prompt"
          rows="3"
          placeholder="e.g. mossy cabin by a cold lake"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
        />
        <button className="button button--accent" type="submit" aria-label="Suggest palettes">
          <Sparkles size={15} />
          <span>Suggest</span>
        </button>
      </form>
      {promptNote && <p className="prompt-note" role="status">{promptNote}</p>}

      {suggestions.length > 0 ? (
        <div className="suggestion-results">
          <div className="suggestion-results__label">
            <span>LOCAL IDEAS</span>
            <span className="suggestion-results__query">for “{suggestionQuery}”</span>
          </div>
          {suggestions.map((palette) => (
            <SuggestionCard
              key={palette.id}
              palette={palette}
              blockCount={blockCount}
              isSelected={selectedSuggestionId === palette.id}
              onChoose={onChoose}
            />
          ))}
        </div>
      ) : (
        <div className="prompt-examples">
          <span>TRY A QUICK PROMPT</span>
          <div className="prompt-examples__chips">
            {PROMPT_EXAMPLES.map((example) => (
              <button key={example} type="button" onClick={() => { setPrompt(example); onSuggest(example); }}>{example}</button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function BlockListInput({ rawList, parsed, visibleCount, onChange, onClear, onNotify }) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  function acceptText(text, fileName = '') {
    if (!text.trim()) {
      onNotify('That file is empty. Try a text list of block IDs.');
      return;
    }
    onChange(text);
    onNotify(fileName ? `Loaded ${fileName}` : 'Block list updated.');
  }

  async function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      try {
        acceptText(await file.text(), file.name);
      } catch {
        onNotify('Could not read that file. Try a plain .txt list.');
      }
      return;
    }
    const droppedText = event.dataTransfer.getData('text/plain');
    if (droppedText) acceptText(droppedText);
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      acceptText(await file.text(), file.name);
    } catch {
      onNotify('Could not read that file. Try a plain .txt list.');
    }
    event.target.value = '';
  }

  return (
    <section className="panel list-panel" aria-labelledby="list-heading">
      <div className="list-panel__heading">
        <div>
          <span className="section-index"><span>04</span> PASTE A BLOCK LIST</span>
          <h2 id="list-heading">Build from names</h2>
        </div>
        <button className="import-button" type="button" onClick={() => fileInputRef.current?.click()}>
          <Upload size={14} />
          <span>Import .txt</span>
        </button>
        <input ref={fileInputRef} className="visually-hidden" type="file" accept=".txt,text/plain" onChange={handleFileChange} />
      </div>
      <p className="panel-description">Paste IDs or names, one per line. The palette updates as you type.</p>
      <div
        className={`list-drop${isDragging ? ' list-drop--active' : ''}`}
        onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
        onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false);
        }}
        onDrop={handleDrop}
      >
        <label className="sr-only" htmlFor="block-list">Paste block names or IDs</label>
        <textarea
          id="block-list"
          spellCheck="false"
          value={rawList}
          onChange={(event) => onChange(event.target.value)}
          placeholder={'minecraft:stone\noak_planks\nmossy_cobblestone'}
        />
        {isDragging && <span className="drop-hint"><Upload size={15} /> Drop to load</span>}
      </div>
      <div className="list-status" aria-live="polite">
        <span className="list-status__valid"><Check size={13} /> {parsed.recognized.length} found · {visibleCount} shown</span>
        {parsed.unknown.length > 0 && (
          <span className="list-status__warning" title={parsed.unknown.join(', ')}>
            {parsed.unknown.length} not found: {parsed.unknown.slice(0, 2).join(', ')}{parsed.unknown.length > 2 ? '…' : ''}
          </span>
        )}
        {parsed.excluded.length > 0 && (
          <span className="list-status__muted" title={parsed.excluded.join(', ')}>
            {parsed.excluded.length} stair / slab / fence / wall block{parsed.excluded.length === 1 ? '' : 's'} skipped
          </span>
        )}
        {parsed.duplicates > 0 && <span className="list-status__muted">{parsed.duplicates} duplicate{parsed.duplicates === 1 ? '' : 's'} ignored</span>}
      </div>
      <div className="list-panel__footer">
        <span><FileText size={13} /> Drop a .txt file or plain text</span>
        <button type="button" onClick={onClear} disabled={!rawList}>Clear list</button>
      </div>
    </section>
  );
}

function LibraryBlock({ block, isAdded, onAdd }) {
  return (
    <button
      className={`library-block${isAdded ? ' library-block--added' : ''}`}
      type="button"
      onClick={() => onAdd(block)}
      disabled={isAdded}
      aria-label={isAdded ? `${formatBlockName(block.id)} is already in your list` : `Add ${formatBlockName(block.id)} to your list`}
    >
      <span className="library-block__visual">
        <BlockArt block={block} />
        <span className="library-block__action">{isAdded ? <Check size={15} /> : <Plus size={16} />}</span>
      </span>
      <span className="library-block__details">
        <strong>{formatBlockName(block.id)}</strong>
        <code>{block.id}</code>
      </span>
    </button>
  );
}

function BlockLibrary({ search, setSearch, category, setCategory, blocks, addedIds, onAdd }) {
  return (
    <section className="panel library-panel" aria-labelledby="library-heading">
      <div className="library-panel__top">
        <div>
          <span className="section-index"><span>05</span> VANILLA BLOCK INDEX</span>
          <h2 id="library-heading">Find a block</h2>
          <p className="panel-description">Search 958 textured blocks. Stairs, slabs, fences, and walls are filtered out.</p>
        </div>
        <div className="library-count"><strong>958</strong><span>BLOCKS</span></div>
      </div>
      <div className="library-controls">
        <div className="library-search">
          <Search size={16} strokeWidth={1.8} />
          <label className="sr-only" htmlFor="block-search">Search vanilla blocks</label>
          <input
            id="block-search"
            type="search"
            placeholder="Search stone, oak planks, deepslate…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button>}
        </div>
        <div className="category-tabs" role="group" aria-label="Filter blocks by group">
          {CATEGORY_LABELS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={category === id}
              className={category === id ? 'is-active' : ''}
              onClick={() => setCategory(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="library-results" aria-live="polite">
        {blocks.length > 0 ? blocks.map((block) => (
          <LibraryBlock key={block.id} block={block} isAdded={addedIds.has(block.id)} onAdd={onAdd} />
        )) : (
          <div className="library-empty">
            <Search size={17} />
            <span>No matching vanilla blocks. Check the spelling or try a shorter search.</span>
          </div>
        )}
      </div>
      <div className="library-footnote">
        <span><Leaf size={14} /> Every swatch uses local vanilla texture files.</span>
        <span>Showing {blocks.length} result{blocks.length === 1 ? '' : 's'}</span>
      </div>
    </section>
  );
}

export default function App() {
  const { rawList, setRawList, blockCount, setBlockCount, title, setTitle, kind, setKind } = usePaletteState();
  const [prompt, setPrompt] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [selectedSuggestionId, setSelectedSuggestionId] = useState('');
  const [suggestionQuery, setSuggestionQuery] = useState('');
  const [promptNote, setPromptNote] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const parsed = useMemo(() => parseBlockList(rawList, catalog), [rawList]);
  const blocks = parsed.recognized.slice(0, blockCount);
  const columns = getGridColumns(blocks.length, 6);
  const addedIds = useMemo(() => new Set(parsed.recognized.map((block) => block.id)), [parsed.recognized]);

  const libraryBlocks = useMemo(() => {
    const query = search.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    let results = catalog;
    if (category !== 'all') results = results.filter((block) => block.group === category);
    if (query) {
      const words = query.split('_').filter(Boolean);
      results = results.filter((block) => {
        const name = `${block.id} ${formatBlockName(block.id).toLowerCase()}`;
        return words.every((word) => name.includes(word));
      }).sort((a, b) => {
        const aPrefix = a.id.startsWith(query) ? 0 : 1;
        const bPrefix = b.id.startsWith(query) ? 0 : 1;
        return aPrefix - bPrefix || a.id.localeCompare(b.id);
      });
    } else if (category === 'all') {
      results = POPULAR_IDS.map((id) => CATALOG_BY_ID.get(id)).filter(Boolean);
    }
    return results.slice(0, 12);
  }, [search, category]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  function notify(message) {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }

  function setCustomList(value, source = 'YOUR LIST') {
    setRawList(value);
    setTitle(value.trim() ? 'Custom mix' : 'Untitled palette');
    setKind(value.trim() ? source : 'EMPTY PALETTE');
    setSelectedSuggestionId('');
  }

  function clearList() {
    setCustomList('', 'EMPTY PALETTE');
    setPromptNote('');
  }

  function resetPalette() {
    setRawList(STARTER.blocks.join('\n'));
    setBlockCount(9);
    setTitle(STARTER.name);
    setKind('STARTER PALETTE');
    setPrompt('');
    setSuggestions([]);
    setSelectedSuggestionId('');
    setSuggestionQuery('');
    setPromptNote('');
    notify('Starter palette restored.');
  }

  function findSuggestions(value) {
    const query = String(value || '').trim();
    if (!query) {
      setSuggestions([]);
      setSelectedSuggestionId('');
      setSuggestionQuery('');
      setPromptNote('');
      return;
    }
    const { prompt: buildPrompt, excludedBlockIds } = parsePromptExclusions(query);
    const ideas = suggestPalettes(query, PRESET_PALETTES, 3);
    const exclusionNote = excludedBlockIds.length > 0
      ? ` Excluding ${excludedBlockIds.map(formatBlockName).join(', ')} from all suggestions.`
      : '';
    setSuggestions(ideas);
    setSelectedSuggestionId('');
    setSuggestionQuery(query);
    setPromptNote(`${!buildPrompt
      ? 'Add a place, style, or color to generate suggestions.'
      : ideas.length > 0
        ? 'Local matches and related block mixes, ranked from curated themes.'
        : 'No curated theme keywords matched. Try a place, style, material, or color.'}${exclusionNote}`);
  }

  function choosePalette(palette) {
    setRawList(palette.blocks.join('\n'));
    setTitle(palette.name);
    setKind('LOCAL SUGGESTION');
    setSelectedSuggestionId(palette.id);
    const excludedBlockIds = parsePromptExclusions(suggestionQuery).excludedBlockIds;
    const exclusionNote = excludedBlockIds.length > 0
      ? ` Excluded ${excludedBlockIds.map(formatBlockName).join(', ')} as requested.`
      : '';
    setPromptNote(`Loaded ${palette.name} with ${Math.min(blockCount, palette.blocks.length)} blocks in view.${exclusionNote}`);
    notify(`${palette.name} loaded.`);
  }

  function addBlock(block) {
    if (addedIds.has(block.id)) {
      notify(`${formatBlockName(block.id)} is already in your list.`);
      return;
    }
    const next = [rawList.trimEnd(), block.id].filter(Boolean).join('\n');
    setCustomList(next, 'BLOCK LIBRARY');
    notify(`${formatBlockName(block.id)} added to your list.`);
  }

  function removeFromPalette(blockId) {
    setCustomList(removeBlockFromList(rawList, blockId), 'YOUR LIST');
    notify(`${formatBlockName(blockId)} removed.`);
  }

  async function copyIds() {
    if (blocks.length === 0) {
      notify('Add a matching block before copying.');
      return;
    }
    const text = blocks.map((block) => `minecraft:${block.id}`).join('\n');
    try {
      await window.navigator.clipboard.writeText(text);
      notify(`Copied ${blocks.length} block IDs.`);
    } catch {
      notify('Clipboard access is blocked here. Export the list instead.');
    }
  }

  function downloadList() {
    if (blocks.length === 0) {
      notify('Add a matching block before exporting.');
      return;
    }
    const text = [`# ${title || 'Block palette'} · Minecraft Java 26.1`, ...blocks.map((block) => `minecraft:${block.id}`)].join('\n');
    const file = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${(title || 'block-palette').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Palette list exported as a .txt file.');
  }

  return (
    <div className="app-shell" id="top">
      <Header onReset={resetPalette} />
      <main className="page-content">
        <section className="workbench" aria-label="Palette workspace">
          <div className="workbench__main">
            <PaletteSize value={blockCount} onChange={setBlockCount} matchCount={parsed.recognized.length} visibleCount={blocks.length} />
            <PaletteCanvas
              blocks={blocks}
              columns={columns}
              title={title}
              kind={kind}
              totalMatches={parsed.recognized.length}
              blockCount={blockCount}
              onRemove={removeFromPalette}
              onCopy={copyIds}
              onDownload={downloadList}
              onClear={clearList}
            />
          </div>
          <aside className="workbench__tools" aria-label="Palette controls">
            <PromptPanel
              prompt={prompt}
              setPrompt={(value) => {
                setPrompt(value);
                if (!value.trim()) {
                  setSuggestions([]);
                  setSelectedSuggestionId('');
                  setSuggestionQuery('');
                }
                if (promptNote) setPromptNote('');
              }}
              blockCount={blockCount}
              suggestions={suggestions}
              selectedSuggestionId={selectedSuggestionId}
              suggestionQuery={suggestionQuery}
              promptNote={promptNote}
              onSuggest={findSuggestions}
              onChoose={choosePalette}
            />
            <BlockListInput
              rawList={rawList}
              parsed={parsed}
              visibleCount={blocks.length}
              onChange={(value) => setCustomList(value, 'YOUR LIST')}
              onClear={clearList}
              onNotify={notify}
            />
          </aside>
        </section>

        <BlockLibrary
          search={search}
          setSearch={setSearch}
          category={category}
          setCategory={setCategory}
          blocks={libraryBlocks}
          addedIds={addedIds}
          onAdd={addBlock}
        />

        <section className="texture-note" aria-label="About the palette suggestions">
          <div className="texture-note__mark"><Sparkles size={16} /></div>
          <div>
            <strong>Suggestions stay on your device.</strong>
            <p>Prompts are matched against hand-built themes and block tags. There is no AI service, account, API key, or prompt upload. Biome-tinted greens use a fixed temperate tint for consistent previews.</p>
          </div>
          <a href="https://github.com/PrismarineJS/minecraft-assets/tree/master/data/26.1" target="_blank" rel="noreferrer">
            Texture source <ArrowUpRight size={14} />
          </a>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-brand"><BrandMark /><span>BLOCK<span>PALETTE</span></span></div>
        <p>Unofficial palette tool · vanilla Java 26.1 textures · Minecraft is not affiliated with this project.</p>
        <span className="footer-version">MADE FOR BUILDERS <span>✦</span></span>
      </footer>

      <div className={`toast${toast ? ' toast--visible' : ''}`} role="status" aria-live="polite">
        <span className="toast__icon"><Check size={15} /></span>
        <span>{toast}</span>
      </div>
    </div>
  );
}
