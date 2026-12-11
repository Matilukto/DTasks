// Tiny element builder and shared widgets.
import { tagBg } from '../palette.js';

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
  return h('span', { class: 'chip', style: { background: tagBg(color), color } }, name);
}
