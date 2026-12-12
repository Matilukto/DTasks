// Tiny element builder and shared widgets.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style') {
      if (typeof value === 'string') el.style.cssText = value;
      else Object.assign(el.style, value);
    } else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  const add = (child) => {
    if (Array.isArray(child)) child.forEach(add);
    else if (child != null && child !== false) el.append(child);
  };
  children.forEach(add);
  return el;
}

// Chip for an item's tag. Uses the live tag when it still exists, else the item's snapshot.
export function tagChip(item, tags) {
  const live = item.tagId ? tags.find((t) => t.id === item.tagId && !t.deletedAt) : null;
  const name = live ? live.name : item.tagName;
  const color = live ? live.color : item.tagColor;
  if (!name || !color) return null;
  // Colour arrives as --tag; the stylesheet derives text and background per theme.
  return h('span', { class: 'chip tag', style: `--tag:${color}` }, name);
}

// SVG element builder (attributes only, no event props).
const SVG_NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value != null && value !== false) el.setAttribute(key, value);
  }
  children.flat().forEach((c) => c && el.append(c));
  return el;
}

// Line icon on a 24px grid; `shapes` is a list of [tag, attrs].
export function icon(shapes) {
  return svg('svg', {
    viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  }, shapes.map(([tag, attrs]) => svg(tag, attrs)));
}
