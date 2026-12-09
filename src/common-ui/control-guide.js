import { controls } from './config.js';

export const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

const key = (label, className = '') => `<kbd class="${className}">${label}</kbd>`;

export function createControlGuide(extraControls) {
  const guide = document.createElement('section');
  guide.className = 'hix-guide';
  const artwork = [
    `<div class="hix-wasd">${key('W')}${key('A')}${key('S')}${key('D')}</div>`,
    `<div class="hix-mouse"><svg viewBox="0 0 94 44"><path d="M4 22h15m-15 0 5-5m-5 5 5 5m81-5H75m15 0-5-5m5 5-5 5"/></svg><svg viewBox="0 0 32 44"><rect x="5" y="2" width="22" height="39" rx="11"/><path d="M16 7v7"/></svg></div>`,
    key('E', 'hix-single-key'),
    key('ESC', 'hix-single-key hix-wide-key'),
  ];

  controls.forEach(([input, description], index) => {
    const tile = document.createElement('div');
    tile.className = 'hix-control-tile';
    tile.innerHTML = `<div class="hix-control-art" aria-hidden="true">${artwork[index]}</div>
      <strong>${description}</strong><span class="hix-sr-only"> ${input}</span>`;
    guide.append(tile);
  });

  if (extraControls.length) {
    const extras = document.createElement('div');
    extras.className = 'hix-extra-controls';
    for (const [input, description] of extraControls) {
      const item = document.createElement('span');
      const cap = document.createElement('kbd');
      cap.textContent = input;
      item.append(cap, description);
      extras.append(item);
    }
    guide.append(extras);
  }
  return guide;
}
