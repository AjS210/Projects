# Block Palette

Block Palette is an unofficial Minecraft palette maker. It uses bundled vanilla Java Edition 26.1 block textures to preview palettes, accepts pasted block IDs or names, and offers prompt-based starter palettes without a remote AI service.

## Features

- Adjust the visible palette size from **6 to 20**.
- Pack blocks into a near-square grid (for example, six blocks use three columns and two rows); the grid never exceeds six columns.
- Paste or drag in a plain-text list. Newlines, commas, and semicolons are accepted; `minecraft:` prefixes and block-state selectors are optional. Unknown names are called out, while stair, slab, fence, fence-gate, and wall variants are skipped.
- Search the vanilla block index and add blocks directly to the list.
- Describe a build in an unrestricted, multiline prompt to rank curated local themes. Prompt matching runs in the browser and makes no AI/API request.
- Copy visible block IDs or export them as a `.txt` file. The current list and size are saved in local browser storage.

## Run locally

```sh
npm ci
npm run dev
```

The app is served by Vite. To run the tests and make a production build:

```sh
npm test
npm run build
```

For the repository's GitHub Pages folder, run:

```sh
npm run build:pages
```

That command writes the static app to `../docs/BlockPalette/` and targets `/Projects/BlockPalette/` for its public asset URLs.

## Vanilla texture files

The app's 758 referenced PNGs are texture files extracted from the Minecraft Java Edition 26.1 assets and bundled for local previews. The block index and texture names were sourced from [PrismarineJS/minecraft-assets](https://github.com/PrismarineJS/minecraft-assets/tree/master/data/26.1). Where vanilla uses biome tinting, grass and foliage previews use a fixed temperate color so the raw grayscale masks look like in-game blocks. See [`public/textures/README.md`](public/textures/README.md) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Minecraft is a trademark of Microsoft Corporation and Mojang Synergies AB. This fan-made tool is not affiliated with, endorsed by, or sponsored by Mojang or Microsoft. The texture artwork remains the property of its respective rights holder; use and redistribution are subject to the applicable Minecraft terms.
