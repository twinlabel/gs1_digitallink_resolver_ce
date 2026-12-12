// Demo data for the live scan map. Nothing here is real: products are illustrative and
// every scan is generated in the browser.
// TODO (coming): replace `nextScan()` with a stream of real resolver request logs.

// Bottle drawing hints: shape, glass colour, label colour, cap colour.
export const PRODUCTS = [
  { id: 'absolut', brand: 'Absolut', name: 'Vodka 70cl', shape: 'tall', glass: '#e9f1f7', label: '#0b3d91', cap: '#0b3d91', ink: '#fff' },
  { id: 'jameson', brand: 'Jameson', name: 'Irish Whiskey', shape: 'round', glass: '#3f7d4e', label: '#f4efe0', cap: '#1f3d2a', ink: '#1f3d2a' },
  { id: 'chivas', brand: 'Chivas Regal', name: '18 Year Old', shape: 'square', glass: '#8a5a1c', label: '#1b1b1b', cap: '#c9a24b', ink: '#e8c874' },
  { id: 'glenlivet', brand: 'The Glenlivet', name: '12 Year Old', shape: 'round', glass: '#b9822d', label: '#f2ead3', cap: '#2a2a2a', ink: '#3a2a10' },
  { id: 'martell', brand: 'Martell', name: 'VSOP Cognac', shape: 'square', glass: '#a8651c', label: '#0f2a5c', cap: '#c9a24b', ink: '#e8c874' },
  { id: 'beefeater', brand: 'Beefeater', name: 'London Dry Gin', shape: 'round', glass: '#d8e6ea', label: '#b3202a', cap: '#222', ink: '#fff' },
  { id: 'havana', brand: 'Havana Club', name: 'Añejo 7 Años', shape: 'round', glass: '#9a5a1a', label: '#f1e3b8', cap: '#8a1f1f', ink: '#6b1d1d' },
  { id: 'ballantines', brand: "Ballantine's", name: 'Finest Blended', shape: 'square', glass: '#cfe5d6', label: '#1d4d2e', cap: '#1d4d2e', ink: '#f4efe0' },
  { id: 'mumm', brand: 'Mumm', name: 'Cordon Rouge', shape: 'champagne', glass: '#1f3a26', label: '#c8102e', cap: '#c8102e', ink: '#fff' },
  { id: 'perrier', brand: 'Perrier-Jouët', name: 'Grand Brut', shape: 'champagne', glass: '#2d4a32', label: '#f4efe0', cap: '#d4af37', ink: '#2d4a32' },
];

export const CITIES = [
  ['Stockholm', 'SE', 59.33, 18.07], ['London', 'GB', 51.5, -0.12], ['Dublin', 'IE', 53.35, -6.26],
  ['Paris', 'FR', 48.85, 2.35], ['Berlin', 'DE', 52.52, 13.4], ['Madrid', 'ES', 40.42, -3.7],
  ['Milan', 'IT', 45.46, 9.19], ['Warsaw', 'PL', 52.23, 21.01], ['Istanbul', 'TR', 41.01, 28.98],
  ['New York', 'US', 40.71, -74.0], ['Los Angeles', 'US', 34.05, -118.24], ['Toronto', 'CA', 43.65, -79.38],
  ['Mexico City', 'MX', 19.43, -99.13], ['São Paulo', 'BR', -23.55, -46.63], ['Buenos Aires', 'AR', -34.6, -58.38],
  ['Lagos', 'NG', 6.52, 3.38], ['Johannesburg', 'ZA', -26.2, 28.05], ['Dubai', 'AE', 25.2, 55.27],
  ['Mumbai', 'IN', 19.07, 72.88], ['Bangkok', 'TH', 13.75, 100.5], ['Singapore', 'SG', 1.35, 103.82],
  ['Shanghai', 'CN', 31.23, 121.47], ['Seoul', 'KR', 37.57, 126.98], ['Tokyo', 'JP', 35.68, 139.69],
  ['Sydney', 'AU', -33.87, 151.21], ['Havana', 'CU', 23.11, -82.37],
].map(([city, cc, lat, lon]) => ({ city, cc, lat, lon }));

const pick = (a) => a[Math.floor(Math.random() * a.length)];
let seq = 0;

export function nextScan() {
  return { id: ++seq, at: Date.now(), product: pick(PRODUCTS), place: pick(CITIES) };
}
