export const SKINS = ['#f1c9a5', '#e2ab7f', '#c98d63', '#8d5c3f'];
export const KITS = ['#d8433c', '#3f6fd0', '#e9b62f', '#3fae74', '#8a55c9', '#e07a2e'];
export const HAIRS = ['#1f1a1a', '#4a2f1d', '#8c8c96', '#2a2140'];

/** 标准杠铃片配色：红 25、蓝 20、黄 15、绿 10、白 5；小片用深色与钢色。 */
export const PLATE_COLORS: Record<string, string> = {
  '25': '#d9302c', '20': '#2457c5', '15': '#e9b81f', '10': '#2f9550', '5': '#f4f4f4', '2.5': '#1b1b1f', '1.25': '#b9bec8',
};

export const METAL = { bar: '#c3c9d6', barDark: '#6f7686', barLight: '#f2f5fa', steel: '#4a5266', steelLight: '#7b849c' };
export const LEATHER = '#5a3620';
export const CROWD_COLORS = ['#4a5578', '#6b5a7a', '#3f5a66', '#7a6a4f', '#5a4a6a', '#44586a', '#6a6a72', '#56607a'];

/** amt > 0 提亮，< 0 压暗，范围 -1..1 */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number): number => {
    const v = (n >> shift) & 255;
    return Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
  };
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
