const DB_PREFIX = 'second_brain_local_db';
const DB_VERSION = 1;
const STORE_NAME = 'documents';

function getUserScopeKey() {
  if (typeof window === 'undefined') return 'anon';
  try {
    const raw = localStorage.getItem('user');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id != null) return String(parsed.id);
      if (parsed?.username) return String(parsed.username);
    }
  } catch {
    // ignore parse error
  }
  return 'anon';
}

function getDbName() {
  return `${DB_PREFIX}_${getUserScopeKey()}`;
}

export function clearLegacyLocalStore() {
  if (typeof window === 'undefined' || !window.indexedDB) return;
  try {
    window.indexedDB.deleteDatabase(DB_PREFIX);
  } catch {
    // ignore
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const req = window.indexedDB.open(getDbName(), DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllLocalDocuments() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        list.sort((a, b) => new Date(b.uploadedAt || 0) - new Date(a.uploadedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB read failed:', err);
    return [];
  }
}

export async function saveLocalDocument(docRecord) {
  const db = await openDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(docRecord);
    req.onsuccess = () => resolve(docRecord);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteLocalDocument(id) {
  const db = await openDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'in', 'on', 'at',
  'to', 'for', 'of', 'with', 'by', 'from', 'as', 'and', 'or', 'but', 'not',
  'this', 'that', 'what', 'which', 'who', 'where', 'when', 'why', 'how',
  'explain', 'describe', 'tell', 'me', 'about', 'please',
]);

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .match(/[a-z0-9_+.#-]+/g)
    ?.filter((t) => t.length > 1 && !STOP_WORDS.has(t)) || [];
}

/**
 * Searches User Side (IndexedDB) document pages locally in the browser
 * and returns top matching excerpts to send as localContextChunks.
 */
export async function searchLocalChunks(query, scopeDocId = '', topK = 5) {
  const docs = await getAllLocalDocuments();
  if (!docs.length || !query?.trim()) return [];

  const targetDocs =
    scopeDocId && scopeDocId.startsWith('local-')
      ? docs.filter((d) => d.id === scopeDocId)
      : docs;

  if (!targetDocs.length) return [];

  const qTerms = tokenize(query);
  const candidates = [];

  for (const doc of targetDocs) {
    const pages = Array.isArray(doc.pages) ? doc.pages : [];
    for (const page of pages) {
      const text = (page.text || '').trim();
      if (!text) continue;

      const lower = text.toLowerCase();
      let score = 0;
      if (qTerms.length === 0) {
        score = 0.65;
      } else {
        let hits = 0;
        for (const term of qTerms) {
          if (lower.includes(term)) hits++;
        }
        if (hits > 0) {
          score = Math.min(0.96, 0.45 + (hits / qTerms.length) * 0.5);
        } else if (scopeDocId && scopeDocId.startsWith('local-')) {
          // If user explicitly scoped to this single local doc, include top pages even on paraphrase
          score = 0.55;
        }
      }

      if (score > 0) {
        candidates.push({
          docId: doc.id,
          fileName: doc.fileName,
          pageNumber: page.pageNumber || 1,
          score: Math.round(score * 1000) / 1000,
          text: text.length > 1800 ? text.substring(0, 1800) : text,
        });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, Math.max(1, Math.min(topK, 8)));
}
