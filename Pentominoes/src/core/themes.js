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
  { id: 'metal', name: 'Metallic Alloy', texture: 'metal-shine', colors: ['#403d40','#625b55','#81746a','#a39483','#c4b7a4','#e3d8c8','#596772','#798e98','#a6b7bc','#c8d7d7','#ad8f60','#d4bb80'] },
  // Retain IDs so existing saved choices automatically use the replacements.
  { id: 'mosaic', name: 'Stone Tiles' },
  // Muted dyes over a warm leather photograph, following the rainbow's color families.
  { id: 'leather', name: 'Dyed Leather', texture: 'leather', colors: ['#496a54','#ddcdb4','#9e9990','#756477','#191d1c','#c9984f','#914c51','#d2a878','#35638e','#aa704b','#666b66','#6d4640'] },
  { id: 'paint', name: 'Pastel Woods', colors: ['#d29e9e','#dfb39a','#e1c399','#dbcea2','#bccb9d','#9bc0a8','#96c2bc','#a5c5cf','#acb9d2','#c1aece','#d1afc0','#d6c2b0'] },
  // Arcade uses luminous block colors; glass colors are pre-tinted.
  { id: 'arcade', name: 'Retro Arcade', colors: ['#22e2a0','#25ddf2','#ff9143','#b65aff','#f63eaa','#ffda39','#f34e57','#ffb349','#397cff','#ee5ad5','#66f140','#957aff'] },
  { id: 'sea-glass', name: 'Sea Glass', colors: ['#27a989','#75d1c2','#358fbc','#a787c5','#165e91','#e2ad4d','#c27175','#93cfa5','#3671b4','#cd8f65','#6ea4a1','#c895b1'] },
  { id: 'animal-prints', name: 'Animal Prints' },
  { id: 'wood-tones', name: 'Hardwoods' },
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
  { name: 'Marble', color: '#d7d4cf' }, { name: 'Slate', color: '#989da2' },
  { name: 'Limestone', color: '#d4c9b6' }, { name: 'Rose quartz', color: '#c09b98' },
  { name: 'Basalt', color: '#545e61' }, { name: 'Sandstone', color: '#c1a681' },
  { name: 'Granite', color: '#a28872' }, { name: 'Quartzite', color: '#b8b4a5' },
  { name: 'Soapstone', color: '#6a8373' }, { name: 'Travertine', color: '#b39e80' },
  { name: 'Dolomite', color: '#8f7c70' }, { name: 'Jade', color: '#b7c2be' },
];
// AI-generated animal-inspired patterns, fixed to each piece in LETTERS order.
export const ANIMAL_PRINTS = [
  { name: 'Zebra', texture: 'animal-zebra', color: '#d9d0bf' },
  { name: 'Cheetah', texture: 'animal-cheetah', color: '#d6a260' },
  { name: 'Alligator', texture: 'animal-alligator', color: '#555a3c' },
  { name: 'Python', texture: 'animal-python', color: '#9d8264' },
  { name: 'Tiger', texture: 'animal-tiger', color: '#cb843d' },
  { name: 'Giraffe', texture: 'animal-giraffe', color: '#b36e39' },
  { name: 'Blue poison dart frog', texture: 'animal-blue-frog', color: '#2360d7' },
  { name: 'Coral snake', texture: 'animal-coral-snake', color: '#b62420' },
  { name: 'Peacock', texture: 'animal-peacock', color: '#16877c' },
  { name: 'Ocelot', texture: 'animal-ocelot', color: '#ae916e' },
  { name: 'Black panther', texture: 'animal-black-panther', color: '#2c2d32' },
  { name: 'Snow leopard', texture: 'animal-snow-leopard', color: '#b7b7b7' },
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
  const animal = theme.id === 'animal-prints' ? ANIMAL_PRINTS[index] : null;
  const color = stone?.color ?? animal?.color ?? theme.colors[index];
  const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
  const light = (r * 299 + g * 587 + b * 114) / 1000 > 145;
  return { color, ink: light ? '#171717' : '#ffffff', outline: PIECE_OUTLINE, texture: animal ? animal.texture : stone ? `veined-stone-${letter.toLowerCase()}` : theme.id === 'paint' ? `pastel-wood-${letter.toLowerCase()}` : theme.id === 'sea-glass' ? `${theme.id}-${letter.toLowerCase()}` : theme.texture, photo: Boolean(stone || animal) || theme.id === 'sea-glass', wood: theme.id === 'paint', textureOpacity: theme.id === 'ocean' ? 0.42 : theme.id === 'garden' ? 0.42 : ['leather', 'desert'].includes(theme.id) ? 0.38 : 0.36 };
}
