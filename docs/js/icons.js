// Line icons, 24x24, drawn with currentColor.
const gearTeeth = Array.from({ length: 8 }, (_, i) => {
  const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
  return `M${(12 + 6.4 * c).toFixed(2)} ${(12 + 6.4 * s).toFixed(2)}L${(12 + 9.4 * c).toFixed(2)} ${(12 + 9.4 * s).toFixed(2)}`;
}).join('');

const P = {
  plusCircle: '<circle cx="12" cy="12" r="9.5"/><path d="M12 8v8M8 12h8"/>',
  plusBold: '<path d="M12 5v14M5 12h14" stroke-width="3.4"/>',
  minusBold: '<path d="M5 12h14" stroke-width="3.4"/>',
  menu: '<path d="M3.5 7h17M3.5 12h17M3.5 17h17"/>',
  back: '<path d="M9 13 4.5 8.5 9 4"/><path d="M4.5 8.5H15a5 5 0 0 1 0 10h-3.5"/>',
  trash: '<path d="M4 6.5h16"/><path d="M9.5 6.5v-2h5v2"/><path d="M6 6.5l1 13a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4l1-13"/><path d="M10 10.5v6.5M14 10.5v6.5"/>',
  history: '<rect x="6" y="3.5" width="13" height="17" rx="2"/><path d="M4 7.5h3.5M4 12h3.5M4 16.5h3.5M10.5 7.5h5M10.5 10.5h5"/>',
  reset: '<path d="M4.6 12a7.4 7.4 0 1 0 2.2-5.3"/><path d="M4.5 3.8v3.4h3.4"/><ellipse cx="12" cy="12" rx="2.1" ry="3.1"/>',
  edit: '<path d="M15.5 4.5l4 4L9 19H5v-4z"/><path d="M13.3 6.7l4 4"/>',
  sort: '<path d="M4 6h9M4 11h7M4 16h5"/><path d="M18 4v16M15 17l3 3 3-3"/>',
  gear: `<circle cx="12" cy="12" r="6.4"/><circle cx="12" cy="12" r="2.6"/><path d="${gearTeeth}" stroke-width="2.6"/>`,
  check: '<circle cx="12" cy="12" r="9.5"/><path d="M8 12.3l2.7 2.7L16 9.6"/>',
  xCircle: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
  handle: '<path d="M5 10.5h14M5 13.5h14"/><path d="M9 6.5l3-3 3 3M9 17.5l3 3 3-3"/>',
  alert: '<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 9.5v5"/><circle cx="12" cy="17" r=".7" fill="currentColor"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  theme: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
  export: '<path d="M12 14.5V3.5M8 7.5l4-4 4 4"/><path d="M7 10.5H5v10h14v-10h-2"/>',
  import: '<path d="M12 3.5v11M8 10.5l4 4 4-4"/><path d="M5 14v6.5h14V14"/>',
  clearHistory: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 3h6v3H9z"/><path d="M9.5 11l5 5M14.5 11l-5 5"/>',
  chevronDown: '<path d="M7 10l5 5 5-5"/>',
  chevronRight: '<path d="M10 7l5 5-5 5"/>',
};

export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}
