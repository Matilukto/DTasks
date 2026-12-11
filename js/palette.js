// Tag colour palette: exactly 8 colours.
export const PALETTE = ['#7fb0ff', '#ff8a80', '#6fd6d0', '#c49bff', '#8fd16a', '#ffd166', '#ff9ecf', '#a0a4ff'];

// First palette colour no live tag uses; when all are used, cycle by live-tag count.
export function nextColor(tags) {
  const live = tags.filter((t) => !t.deletedAt);
  const used = new Set(live.map((t) => t.color));
  return PALETTE.find((c) => !used.has(c)) ?? PALETTE[live.length % PALETTE.length];
}

// The colour at 18% alpha, for tag chip backgrounds.
export function tagBg(color) {
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},0.18)`;
}
