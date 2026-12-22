// Small flat pictures for the shop and the tool tray (SVG, drawn here).
const S = (b, v = '0 0 60 60') => `<svg viewBox="${v}" aria-hidden="true">${b}</svg>`;
const P = (d, f) => `<path d="${d}" fill="${f}"/>`; const L = (d, s, w = 4) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; const C = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const brush = (w, c) => P(`M${30 - w} 30h${w * 2}l-1 9q${-w + 1} 18 ${-w + 1} 18t${-w + 1} -18z`, c) + P(`M${30 - w} 24h${w * 2}v8h${-w * 2}z`, '#8fa3a8') + P('M26 4q4-3 8 0l-1 21h-6z', '#9c5a2e');
export const ICON = {
  fat: S(brush(14, '#d9482b')), medium: S(brush(9, '#1f6f6f')), fine: S(brush(5, '#e3a72f')), hair: S(brush(2.4, '#2b2438')),
  dunk: S(P('M10 20h40l-5 34H15z', '#8fa3a8') + P('M10 20h40l-1 8H11z', '#6d8288') + `<ellipse cx="30" cy="20" rx="20" ry="6" fill="#d9482b"/>` + L('M12 18Q30-10 48 18', '#6b3f2a', 3) + P('M34 22q6 0 5 10t-6 8q-4-2-1-9z', '#d9482b')),
  pots: S(P('M12 22h36l-3 32H15z', '#1f6f6f') + `<ellipse cx="30" cy="22" rx="18" ry="6" fill="#e3a72f"/>` + P('M20 24q4 10 1 16t-6-4z', '#e3a72f')),
  ruler: S(P('M6 40L44 6l11 12L17 53z', '#e3a72f') + L('M15 36l5 6M23 29l4 4M31 22l5 6M39 15l4 4', '#6b3f2a', 2.5)),
  mirror: S(`<ellipse cx="30" cy="22" rx="17" ry="19" fill="#e3a72f"/><ellipse cx="30" cy="22" rx="12.5" ry="14.5" fill="#cfe3dc"/>` + P('M26 40h8l2 17h-12z', '#e3a72f') + L('M24 24l8-10', '#fff', 3)),
  trace: S(P('M9 8l38-3 4 44-39 5z', '#fff3d6') + L('M17 40q6-22 14-14t13-12', '#2b2438', 2.5) + L('M18 18l8-1M19 25l5 0', '#2b2438', 2) + P('M44 52l10-22 5 3-11 21z', '#d9482b')),
  potato: S(P('M9 34q0-20 21-21t23 17-20 22T9 34z', '#c98b4a') + `<ellipse cx="33" cy="31" rx="14" ry="13" fill="#f3e0b4"/>` + P('M33 22l3 6 7 1-5 4 1 7-6-3-6 3 1-7-5-4 7-1z', '#d9482b')),
  stairs: S(P('M6 54V44h12V34h12V24h12V14h12v40z', '#9c5a2e') + L('M6 44h12V34h12V24h12V14h12', '#6b3f2a', 3) + L('M10 28l-3-6M17 24l-1-7M25 18l1-7', '#d9482b', 3)),
  lungs: S(P('M27 14h6v14h-6z', '#e99a8f') + P('M27 24q-18-6-19 18t18 9z', '#d9482b') + P('M33 24q18-6 19 18t-18 9z', '#d9482b')),
  bulb: S(C(30, 23, 17, '#f6d873') + P('M22 36h16l-2 14H24z', '#8fa3a8') + L('M25 26l5 5 5-5', '#b47c17', 3)),
  jar: S(P('M14 16h32l3 8v28q0 4-5 4H16q-5 0-5-4V24z', '#cfe3dc') + P('M13 32h34v22H13z', '#e3a72f') + C(21, 38, 5, '#b47c17') + C(33, 36, 5, '#c98b1f') + C(41, 44, 5, '#b47c17') + C(27, 47, 5, '#c98b1f') + P('M13 8h34v9H13z', '#d9482b')),
  milk: S(`<ellipse cx="30" cy="36" rx="25" ry="13" fill="#1f6f6f"/><ellipse cx="30" cy="32" rx="22" ry="9" fill="#fff"/>` + C(23, 31, 2.5, '#dfe9ea') + C(36, 33, 3, '#dfe9ea')),
  nap: S(P('M38 8a22 22 0 1 0 14 34A20 20 0 0 1 38 8z', '#e3a72f') + `<text x="38" y="27" font-family="Londrina Solid" font-size="19" fill="#1e2f4a">Z</text><text x="49" y="16" font-family="Londrina Solid" font-size="13" fill="#1e2f4a">Z</text>`),
  friend: S(P('M5 24l6 5h8l6-5v18q0 8-10 8T5 42z', '#de7828') + P('M29 16l8 6h10l8-6v24q0 11-13 11T29 40z', '#2b2838') + C(38, 34, 2.4, '#f7e08a') + C(47, 34, 2.4, '#f7e08a') + C(12, 38, 1.8, '#2b2438') + C(19, 38, 1.8, '#2b2438')),
  undo: S(L('M20 14L8 26l12 12M9 26h26q16 0 16 14t-14 13H26', '#2b2438', 6)), wash: S(P('M8 26q22-10 44 0l-5 26q-17 7-34 0z', '#9cc7c9') + C(20, 17, 6, '#dbecec') + C(34, 13, 8, '#dbecec') + C(44, 21, 4, '#dbecec')),
  eye: S(P('M4 31q26-32 52 0-26 30-52 0z', '#fff8e6') + L('M4 31q26-32 52 0-26 30-52 0z', '#2b2438', 3.5) + C(30, 31, 10, '#1f6f6f') + C(30, 31, 4.6, '#2b2438')),
  flip: S(P('M26 10v40L5 50z', '#d9482b') + P('M34 10v40l21 0z', '#e99a8f') + L('M30 6v48', '#2b2438', 2.5)),
};
export const STAR = '<svg viewBox="0 0 24 24"><path d="M12 1.6l3.1 6.9 7.4.8-5.6 5 1.6 7.4L12 18l-6.6 3.7L7 14.3l-5.5-5 7.4-.8z"/></svg>';
export const stars = (a) => `<span class="stars">${a.map((y) => STAR.replace('<svg', y ? '<svg class="y"' : '<svg')).join('')}</span>`;
export const potSvg = (col) => `<svg viewBox="0 0 62 72"><path d="M8 26h46l-4 38q-19 7-38 0z" fill="#fff8e6" stroke="#2b2438" stroke-width="2.5"/>${col ? `<path d="M9 27q22 7 44 0l1 4q-3 1-4 9t-6 3q-1-7-6-6t-5 15q-3 5-6 0-1-14-6-14t-5 5q-5 3-6-6z" fill="${col}"/><ellipse cx="31" cy="25" rx="23" ry="8" fill="${col}" stroke="#2b2438" stroke-width="2.5"/>` : '<ellipse cx="31" cy="25" rx="23" ry="8" fill="#ecdcb6" stroke="#2b2438" stroke-width="2.5" stroke-dasharray="5 4"/>'}</svg>`;
