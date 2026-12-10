const locks = new Set();
let previous;

// Dialogs can overlap or unmount in either order during navigation.
export function lockPageScroll() {
  const token = {};
  if (!locks.size) {
    previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
  }
  locks.add(token);
  return () => {
    if (!locks.delete(token)) return;
    if (!locks.size) document.documentElement.style.overflow = previous;
  };
}
