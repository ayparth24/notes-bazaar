// Repo me bundled official material (content/index.json).
//
// Ye files kisi server par nahi, repo me hi hain — isliye GitHub Pages par
// turant dikhti hain, chahe backend connect ho ya na ho. Ye read-only hain:
// delete ya rate nahi ho sakti, sirf padhi aur download ki ja sakti hai.

const MANIFEST = 'content/index.json';

let cache = null;

export async function loadBundle() {
  if (cache) return cache;
  try {
    const res = await fetch(MANIFEST, { cache: 'no-cache' });
    if (!res.ok) throw new Error('manifest ' + res.status);
    const items = await res.json();
    if (!Array.isArray(items)) throw new Error('manifest format');
    cache = items.map((item, index) => ({
      id: 'bundle-' + item.file,
      ownerId: 'bundle',
      ownerName: 'Notes Bazaar',
      title: item.title,
      subject: item.subject,
      classLevel: item.classLevel,
      kind: item.kind || 'notes',
      description: item.description || '',
      fileName: item.downloadName || String(item.file).split('/').pop(),
      fileType: 'application/pdf',
      fileSize: Number(item.size) || 0,
      downloadCount: 0,
      ratingAvg: 0,
      ratingCount: 0,
      myRating: 0,
      createdAt: new Date(Date.UTC(2026, 11, 1) - index * 60000).toISOString(),
      fileUrl: item.file,
      official: true,
      chapter: item.chapter || 0
    }));
  } catch (err) {
    console.warn('Bundled content load nahi hui:', err);
    cache = [];
  }
  return cache;
}

/** Bundle items jo current filter se match karte hain (manifest order me). */
export function matchBundle(items, { q = '', classLevel = '', kind = '' } = {}) {
  const term = String(q || '').trim().toLowerCase();
  return items.filter((n) => {
    if (kind && n.kind !== kind) return false;
    if (classLevel && n.classLevel !== classLevel) return false;
    if (!term) return true;
    return [n.title, n.subject, n.description, 'class 10'].join(' ').toLowerCase().includes(term);
  });
}

export function findBundled(items, id) {
  return items.find((n) => n.id === id) || null;
}
