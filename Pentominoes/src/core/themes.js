import { LETTERS, PIECES } from './puzzle.js';

// Textured palettes use CC0 surface images (see public/textures/README.md).
export const THEMES = [
  { id: 'rainbow', name: 'Default Rainbow' },
  { id: 'gray', name: '12 Shades of Gray', colors: ['#000000','#171717','#2e2e2e','#464646','#5d5d5d','#747474','#8b8b8b','#a2a2a2','#b9b9b9','#d1d1d1','#e8e8e8','#ffffff'] },
  { id: 'ocean', name: 'Ocean Stone', texture: 'ocean-water', colors: ['#173d60','#245f78','#277b87','#30a1a5','#70c4c1','#b3e4dd','#264c7d','#3c7dab','#67aacf','#9bd3e8','#ccdfea','#647d91'] },
  { id: 'desert', name: 'Desert Clay', texture: 'clay-smooth', colors: ['#647465','#ded1b9','#a79e91','#8d7681','#49413a','#bc995f','#9b6357','#d0ab83','#617888','#b67c61','#858a7b','#805b4d'] },
  { id: 'garden', name: 'Garden Cotton', texture: 'cotton', colors: ['#224e39','#376c45','#588b4d','#88aa62','#b7c786','#e0dfb0','#507c77','#85aca3','#c4d6c3','#a58a9a','#dbb3b6','#e9d4bd'] },
  // Retain the former Denim ID so existing selections use the replacement.
  // Sampled from the supplied PPG swatches: Dusty Trail, Moth Gray, Tanglewood,
  // Pony Tail, Lion's Mane, Monkey Madness, Cherokee Red, Grapevine, Lava Gray,
  // Red Gumball, Blue Lava and Mountain Forest. Screen colors are approximate.
  { id: 'denim', name: 'Fallingwater', colors: ['#c8bca2','#d0caba','#a38f84','#d1bd98','#deb468','#63574b','#75403a','#5d573d','#5f666c','#aa353d','#334e6b','#4e6839'] },
  { id: 'metal', name: 'Metallic Alloy', texture: 'metal', colors: ['#403d40','#625b55','#81746a','#a39483','#c4b7a4','#e3d8c8','#596772','#798e98','#a6b7bc','#c8d7d7','#ad8f60','#d4bb80'] },
  // Retain IDs so existing saved choices automatically use the replacements.
  { id: 'mosaic', name: 'Stone' },
  // Muted dyes over a warm leather photograph, following the rainbow's color families.
  { id: 'leather', name: 'Dyed Leather', texture: 'leather', colors: ['#496a54','#ddcdb4','#9e9990','#756477','#191d1c','#c9984f','#914c51','#d2a878','#35638e','#aa704b','#666b66','#6d4640'] },
  { id: 'paint', name: 'Painted Planks', texture: 'paint', colors: ['#b84d4d','#df7a56','#e7a665','#e5cf86','#91a96c','#57896e','#478d8c','#5e9fb0','#7085a9','#987ca0','#c38f9e','#d8b6a3'] },
  { id: 'wood-tones', name: 'Wood Tones' },
];

// One fixed hardwood per letter; approximations are disclosed in wood-details.html.
export const WOODS = [
  { id: 'ebony', name: 'Ebony' },
  { id: 'ash', name: 'Ash' },
  { id: 'mahogany', name: 'Mahogany' },
  { id: 'maple', name: 'Maple' },
  { id: 'purpleheart', name: 'Purpleheart' },
  { id: 'cherry', name: 'Cherry' },
  { id: 'bloodwood', name: 'Bloodwood', approximation: 'red-tinted cherry' },
  { id: 'oak', name: 'Oak' },
  { id: 'cocobolo', name: 'Cocobolo' },
  { id: 'teak', name: 'Teak' },
  { id: 'walnut', name: 'Walnut' },
  { id: 'zebra', name: 'Zebrawood' },
];

// Each surface is a real photograph; see the texture credits for individual sources.
export const STONES = [
  { texture: 'stone-quartz', color: '#c9c6c2' },
  { texture: 'stone-granite', color: '#a0a0a0' },
  { texture: 'stone-marble_rock_01', color: '#a69e91' },
  { texture: 'stone-quartzite', color: '#b59894' },
  { texture: 'stone-dark_rock', color: '#2f2822' },
  { texture: 'stone-marble_cliff_01', color: '#b7a48c' },
  { texture: 'stone-grey_cartago_01', color: '#8a7968' },
  { texture: 'stone-marble_rock_02', color: '#aaa399' },
  { texture: 'stone-dark_rock_02', color: '#4b4136' },
  { texture: 'stone-marble_cliff_03', color: '#968c7c' },
  { texture: 'stone-granite_tile_04', color: '#897b6f' },
  { texture: 'stone-marble_rock_03', color: '#a9a499' },
];
// Mid-tones used for the shared-grain palette, in the same order as WOODS.
const WOOD_TONE_COLORS = ['#412617','#c37835','#bc6733','#eee7d8','#753c86','#be783e','#9b2816','#e2cbb4','#93513b','#ad6e2e','#654633','#a46630'];

export const themeById = (id) => THEMES.find((theme) => theme.id === id) ?? THEMES[0];
export const woodById = (id) => WOODS.find((wood) => wood.id === id) ?? WOODS[0];
export function pieceAppearance(letter, themeId = 'rainbow', woodId = 'oak') {
  const original = PIECES[letter];
  const theme = themeById(themeId);
  if (theme.id === 'rainbow') return { ...original };
  if (theme.id === 'wood-tones') {
    const index = LETTERS.indexOf(letter);
    const id = WOODS[index]?.id ?? WOODS[0].id;
    return { color: WOOD_TONE_COLORS[index] ?? WOOD_TONE_COLORS[0], ink: ['ebony', 'walnut', 'purpleheart', 'bloodwood'].includes(id) ? '#ffffff' : '#21140c', outline: id === 'ebony' ? '#e8d7b9' : '#24150e', texture: `wood-tone-${id}`, wood: true };
  }
  const stone = theme.id === 'mosaic' ? STONES[LETTERS.indexOf(letter)] : null;
  const color = stone?.color ?? theme.colors[LETTERS.indexOf(letter)];
  const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
  const light = (r * 299 + g * 587 + b * 114) / 1000 > 145;
  return { color, ink: light ? '#171717' : '#ffffff', outline: light ? '#262626' : '#f4f0e7', texture: stone?.texture ?? theme.texture, photo: Boolean(stone), textureOpacity: theme.id === 'ocean' ? 0.42 : ['leather', 'desert'].includes(theme.id) ? 0.38 : 0.36 };
}
