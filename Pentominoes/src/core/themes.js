import { LETTERS, PIECES } from './puzzle.js';

// Textured palettes use CC0 surface images (see public/textures/README.md).
export const THEMES = [
  { id: 'rainbow', name: 'Default Rainbow' },
  { id: 'gray', name: '12 Shades of Gray', colors: ['#000000','#171717','#2e2e2e','#464646','#5d5d5d','#747474','#8b8b8b','#a2a2a2','#b9b9b9','#d1d1d1','#e8e8e8','#ffffff'] },
  { id: 'ocean', name: 'Ocean Stone', texture: 'granite', colors: ['#173d60','#245f78','#277b87','#30a1a5','#70c4c1','#b3e4dd','#264c7d','#3c7dab','#67aacf','#9bd3e8','#ccdfea','#647d91'] },
  { id: 'desert', name: 'Desert Clay', texture: 'terracotta', colors: ['#642c28','#994537','#bf5c3c','#dd8252','#eeaf74','#f2d1a3','#886047','#ba8761','#d9ad86','#f1c9a3','#735a50','#c17b69'] },
  { id: 'garden', name: 'Garden Cotton', texture: 'cotton', colors: ['#224e39','#376c45','#588b4d','#88aa62','#b7c786','#e0dfb0','#507c77','#85aca3','#c4d6c3','#a58a9a','#dbb3b6','#e9d4bd'] },
  // Retain the former Denim ID so existing selections use the replacement.
  // Sampled from the supplied PPG swatches: Dusty Trail, Moth Gray, Tanglewood,
  // Pony Tail, Lion's Mane, Monkey Madness, Cherokee Red, Grapevine, Lava Gray,
  // Red Gumball, Blue Lava and Mountain Forest. Screen colors are approximate.
  { id: 'denim', name: 'Fallingwater', colors: ['#c8bca2','#d0caba','#a38f84','#d1bd98','#deb468','#63574b','#75403a','#5d573d','#5f666c','#aa353d','#334e6b','#4e6839'] },
  { id: 'metal', name: 'Metallic Alloy', texture: 'metal', colors: ['#403d40','#625b55','#81746a','#a39483','#c4b7a4','#e3d8c8','#596772','#798e98','#a6b7bc','#c8d7d7','#ad8f60','#d4bb80'] },
  { id: 'mosaic', name: 'Marble Mosaic', texture: 'mosaic', colors: ['#365d66','#4b8084','#78a7a4','#b0c8bc','#d6d9c8','#eee6d6','#6a6680','#9990a4','#c5b6bd','#d6a49c','#b97e75','#7c5f61'] },
  { id: 'leather', name: 'Vintage Leather', texture: 'leather', colors: ['#3f2927','#5e3830','#7a4835','#9c5b3c','#b87850','#cf9c72','#e0ba93','#6b5445','#8c725c','#ab927a','#c8b6a0','#e4d5bf'] },
  { id: 'paint', name: 'Painted Planks', texture: 'paint', colors: ['#b84d4d','#df7a56','#e7a665','#e5cf86','#91a96c','#57896e','#478d8c','#5e9fb0','#7085a9','#987ca0','#c38f9e','#d8b6a3'] },
  { id: 'wood', name: 'Wood-grain Pieces' },
];

// Eight use photographs identified as those species. The rest are honest visual
// approximations using a related or similarly figured CC0 wood texture.
export const WOODS = [
  { id: 'oak', name: 'Oak' }, { id: 'maple', name: 'Maple' },
  { id: 'walnut', name: 'Walnut' }, { id: 'cherry', name: 'Cherry' },
  { id: 'mahogany', name: 'Mahogany', approximation: 'sapele' },
  { id: 'spruce', name: 'Spruce', approximation: 'pine' },
  { id: 'redwood', name: 'Redwood', approximation: 'cedar' },
  { id: 'bamboo', name: 'Bamboo' }, { id: 'ebony', name: 'Ebony', approximation: 'darkened and recolored Macassar ebony' },
  { id: 'teak', name: 'Teak' }, { id: 'zebra', name: 'Zebra', approximation: 'figured veneer' },
  { id: 'cocobolo', name: 'Cocobolo', approximation: 'tinted poplar burl' },
  { id: 'purpleheart', name: 'Purpleheart' },
  { id: 'bloodwood', name: 'Bloodwood', approximation: 'red-tinted cherry' },
];

export const themeById = (id) => THEMES.find((theme) => theme.id === id) ?? THEMES[0];
export const woodById = (id) => WOODS.find((wood) => wood.id === id) ?? WOODS[0];
export function pieceAppearance(letter, themeId = 'rainbow', woodId = 'oak') {
  const original = PIECES[letter];
  const theme = themeById(themeId);
  if (theme.id === 'rainbow') return { ...original };
  if (theme.id === 'wood') return { color: '#a77950', ink: woodId === 'ebony' || woodId === 'walnut' || woodId === 'purpleheart' || woodId === 'bloodwood' ? '#ffffff' : '#21140c', outline: woodId === 'ebony' ? '#e8d7b9' : '#24150e', texture: woodById(woodId).id, wood: true };
  const color = theme.colors[LETTERS.indexOf(letter)];
  const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
  const light = (r * 299 + g * 587 + b * 114) / 1000 > 145;
  return { color, ink: light ? '#171717' : '#ffffff', outline: light ? '#262626' : '#f4f0e7', texture: theme.texture };
}
