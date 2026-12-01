import { LETTERS, PIECES } from './puzzle.js';

// Texture sources and AI-generated surfaces are documented in public/textures/README.md.
export const PIECE_OUTLINE = '#0b0b0b';
export const THEMES = [
  { id: 'rainbow', name: 'Default Rainbow' },
  { id: 'gray', name: '12 Shades of Gray', colors: ['#000000','#171717','#2e2e2e','#464646','#5d5d5d','#747474','#8b8b8b','#a2a2a2','#b9b9b9','#d1d1d1','#e8e8e8','#ffffff'] },
  { id: 'ocean', name: 'Ocean Stone', texture: 'ocean-water', colors: ['#173d60','#245f78','#277b87','#30a1a5','#70c4c1','#b3e4dd','#264c7d','#3c7dab','#67aacf','#9bd3e8','#ccdfea','#647d91'] },
  { id: 'desert', name: 'Desert Clay', texture: 'clay-smooth', colors: ['#5e715f','#decba9','#a49887','#8b6e7c','#483e36','#c5974b','#9d5a4b','#d7a56f','#587487','#be724e','#808774','#815544'] },
  { id: 'garden', name: 'Mossy Garden', texture: 'moss-garden', colors: ['#294b30','#446b3d','#688445','#91a85a','#b6c784','#cdd6a0','#396453','#608b68','#8eab83','#777c3c','#a2aa69','#b6c1a0'] },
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
  { id: 'paint', name: 'Pastel Woods', colors: ['#d69b9a','#e4b295','#e6c494','#dfd09e','#bdce9a','#98c3a7','#93c5be','#a2c7d2','#a9b8d5','#c1acd0','#d3adc0','#d9c2ad'] },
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

// Stone-inspired colors share one stylized veined surface, not photographs of each stone.
export const STONES = [
  { name: 'Marble', color: '#d6d4d0' }, { name: 'Slate', color: '#999da1' },
  { name: 'Limestone', color: '#d1c8b9' }, { name: 'Rose quartz', color: '#bc9e9c' },
  { name: 'Basalt', color: '#555d60' }, { name: 'Sandstone', color: '#bba587' },
  { name: 'Granite', color: '#9e8876' }, { name: 'Quartzite', color: '#b6b3a7' },
  { name: 'Soapstone', color: '#6c8174' }, { name: 'Travertine', color: '#ae9d85' },
  { name: 'Dolomite', color: '#8c7d73' }, { name: 'Jade', color: '#b8c1be' },
];
// Mid-tones used for the shared-grain palette, in the same order as WOODS.
const WOOD_TONE_COLORS = ['#412617','#c37835','#bc6733','#eee7d8','#753c86','#be783e','#9b2816','#e2cbb4','#93513b','#ad6e2e','#654633','#a46630'];

export const themeById = (id) => THEMES.find((theme) => theme.id === id) ?? THEMES[0];
export const woodById = (id) => WOODS.find((wood) => wood.id === id) ?? WOODS[0];
export function pieceAppearance(letter, themeId = 'rainbow', woodId = 'oak') {
  const original = PIECES[letter];
  const theme = themeById(themeId);
  if (theme.id === 'rainbow') return { ...original, outline: PIECE_OUTLINE };
  if (theme.id === 'wood-tones') {
    const index = LETTERS.indexOf(letter);
    const id = WOODS[index]?.id ?? WOODS[0].id;
    return { color: WOOD_TONE_COLORS[index] ?? WOOD_TONE_COLORS[0], ink: ['ebony', 'walnut', 'purpleheart', 'bloodwood'].includes(id) ? '#ffffff' : '#21140c', outline: PIECE_OUTLINE, texture: `wood-tone-${id}`, wood: true };
  }
  const index = LETTERS.indexOf(letter);
  const stone = theme.id === 'mosaic' ? STONES[index] : null;
  const color = stone?.color ?? theme.colors[LETTERS.indexOf(letter)];
  const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
  const light = (r * 299 + g * 587 + b * 114) / 1000 > 145;
  return { color, ink: light ? '#171717' : '#ffffff', outline: PIECE_OUTLINE, texture: stone ? `veined-stone-${letter.toLowerCase()}` : theme.id === 'paint' ? `pastel-wood-${letter.toLowerCase()}` : theme.texture, photo: Boolean(stone), wood: theme.id === 'paint', textureOpacity: theme.id === 'ocean' ? 0.42 : theme.id === 'garden' ? 0.30 : ['leather', 'desert'].includes(theme.id) ? 0.38 : 0.36 };
}
