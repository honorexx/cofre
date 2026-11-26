// API do Cofre: guarda os dados no Vercel Blob, protegidos por PIN.
// Variáveis de ambiente (configure no painel do Vercel, nunca no código):
//   COFRE_PIN     -> PIN de acesso
//   COFRE_SECRET  -> texto aleatório usado no caminho do arquivo
//   COFRE_SEED    -> (opcional) JSON inicial com os dados
//   BLOB_READ_WRITE_TOKEN -> criado automaticamente ao ligar o Blob ao projeto
import { put, list, del } from '@vercel/blob';
import crypto from 'node:crypto';

const PREFIX = () => `cofre/${process.env.COFRE_SECRET || 'dev'}/`;
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

async function readAll() {
  const { blobs } = await list({ prefix: PREFIX() });
  if (!blobs.length) { try { return JSON.parse(process.env.COFRE_SEED || '{}'); } catch { return {}; } }
  blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
  const r = await fetch(blobs[0].url, { cache: 'no-store' });
  return r.ok ? r.json() : {};
}
async function writeAll(docs) {
  const name = `${PREFIX()}state-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.json`;
  await put(name, JSON.stringify(docs), { access: 'public', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60 });
  const { blobs } = await list({ prefix: PREFIX() });
  const old = blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)).slice(5).map(b => b.url);
  if (old.length) await del(old);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const pin = process.env.COFRE_PIN;
  if (!pin) return res.status(500).json({ error: 'COFRE_PIN não configurado' });
  if (!safeEq(req.headers['x-cofre-pin'] || '', pin)) { await new Promise(r => setTimeout(r, 600)); return res.status(401).json({ error: 'PIN incorreto' }); }
  try {
    if (req.method === 'GET') return res.status(200).json({ docs: await readAll() });
    if (req.method === 'PUT') {
      const { id, data } = req.body || {};
      if (!/^(cfg|m-\d{4}-\d{2})$/.test(id || '') || typeof data !== 'object') return res.status(400).json({ error: 'documento inválido' });
      const docs = await readAll(); docs[id] = data; await writeAll(docs);
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, PUT'); return res.status(405).end();
  } catch (e) { console.error(e); return res.status(500).json({ error: 'falha no armazenamento' }); }
}
