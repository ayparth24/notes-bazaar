// Chhote shared helpers — koi library nahi, sab plain JS.

export const CLASSES = ['Class 9', 'Class 10', 'Class 11', 'Class 12', 'College'];

// Teen alag slots — browse me bhi, upload me bhi.
export const KINDS = [
  { id: 'notes', label: 'Notes', short: 'Notes' },
  { id: 'questions', label: 'Practice questions', short: 'Questions' },
  { id: 'mindmap', label: 'Mind maps', short: 'Mind map' }
];

export const KIND_IDS = KINDS.map((k) => k.id);

export function kindLabel(id) {
  const k = KINDS.find((x) => x.id === id);
  return k ? k.label : 'Notes';
}

export function kindShort(id) {
  const k = KINDS.find((x) => x.id === id);
  return k ? k.short : 'Notes';
}

export const SUBJECTS = [
  'Physics', 'Chemistry', 'Maths', 'Biology', 'English', 'Hindi',
  'Economics', 'History', 'Geography', 'Computer Science',
  'Accountancy', 'Business Studies', 'Political Science'
];

export const FILE_KINDS = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPG',
  'text/plain': 'TXT',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX'
};

export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Har user text isi se guzarta hai. Bina iske koi bhi HTML ghusa sakta hai. */
export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  return (n / (1024 * 1024)).toFixed(1) + ' MB';
}

export function timeAgo(iso) {
  const then = new Date(iso).getTime();
  if (!then) return '';
  const secs = Math.max(1, Math.floor((Date.now() - then) / 1000));
  const units = [
    [60, 'sec'], [60, 'min'], [24, 'hour'], [7, 'day'], [4.35, 'week'], [12, 'month']
  ];
  let value = secs;
  let label = 'sec';
  for (const [step, name] of units) {
    if (value < step) { label = name; break; }
    value = value / step;
    label = name;
  }
  const rounded = Math.max(1, Math.round(value));
  return rounded + ' ' + label + (rounded === 1 ? '' : 's') + ' pehle';
}

export function avgOf(sum, count) {
  if (!count) return 0;
  return Math.round((sum / count) * 10) / 10;
}

export function starRow(avg) {
  const full = Math.round(avg);
  let out = '';
  for (let i = 1; i <= 5; i++) out += i <= full ? '★' : '☆';
  return out;
}

export function fileKind(mime) {
  return FILE_KINDS[mime] || String(mime || '').split('/').pop().toUpperCase().slice(0, 4) || 'FILE';
}

// Subject ke naam se ek rainbow hue — sirf blue/violet/pink/amber ke beech.
// Green (90-165) aur red (0-20, 340-360) jaan-boojh kar chhode hue hain.
const HUES = [205, 222, 250, 272, 295, 320, 34, 50];

export function hueFor(text) {
  let h = 0;
  for (const ch of String(text || '')) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return HUES[h % HUES.length];
}

export function initial(name) {
  return String(name || '?').trim().charAt(0).toUpperCase() || '?';
}

export function toast(message, kind) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 3800);
}

export function extOf(fileName, mime) {
  const m = String(fileName || '').match(/\.([a-z0-9]{1,5})$/i);
  if (m) return m[1].toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg') return 'jpg';
  return 'bin';
}
