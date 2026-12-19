// Small inline SVG icon set (24×24, stroke-based).
const p = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;

window.ICONS = {
  select: p('<path d="M5 3l6 16 2.5-6.5L20 10z"/>'),
  arrow: p('<path d="M5 19L19 5M10 5h9v9"/>'),
  rect: p('<rect x="4" y="5" width="16" height="14" rx="2"/>'),
  ellipse: p('<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>'),
  line: p('<path d="M5 19L19 5"/>'),
  pen: p('<path d="M4 20c3-1 4-6 7-9s6-4 8-2-1 5-4 8-8 4-9 7"/>'),
  highlight: p('<path d="M4 20h7M14 4l6 6-8 8H6v-6z"/>'),
  text: p('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
  counter: p('<circle cx="12" cy="12" r="8"/><path d="M11 9l2-1v8"/>'),
  pixelate: p(
    '<rect x="4" y="4" width="5" height="5"/><rect x="9.5" y="9.5" width="5" height="5"/><rect x="15" y="4" width="5" height="5"/><rect x="4" y="15" width="5" height="5"/><rect x="15" y="15" width="5" height="5"/>',
  ),
  crop: p('<path d="M6 2v16h16M2 6h16v16"/>'),
  undo: p('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
  redo: p('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
  copy: p('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>'),
  save: p('<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>'),
  pin: p('<path d="M15 3l6 6-3 1-4 4 1 5-2 1-4-4-5 5M9 11L5 7l1-2 5 1 4-4"/>'),
  close: p('<path d="M6 6l12 12M18 6L6 18"/>'),
  trash: p('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  folder: p('<path d="M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>'),
  edit: p('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>'),
};
