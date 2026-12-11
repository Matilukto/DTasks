// Double-tap detection. The first tap arms it; a second tap within the window fires and resets.
export function createDoubleTap(windowMs = 350) {
  let last = null;
  return (t) => {
    if (last !== null && t - last <= windowMs) {
      last = null;
      return true;
    }
    last = t;
    return false;
  };
}

export function onDoubleTap(el, fn, windowMs = 350) {
  const tap = createDoubleTap(windowMs);
  el.addEventListener('pointerup', (e) => {
    if (tap(e.timeStamp)) fn(e);
  });
}
