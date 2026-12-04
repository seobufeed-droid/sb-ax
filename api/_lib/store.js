// 서부AX 저장소: Vercel Blob(비공개 스토어)에 JSON 문서와 파일을 둡니다.
// BLOB_READ_WRITE_TOKEN 이 없고 AX_LOCAL_DIR 가 있으면 로컬 폴더에 저장합니다 (개발·테스트용).
import { promises as fs } from 'node:fs';
import path from 'node:path';

const LOCAL = !process.env.BLOB_READ_WRITE_TOKEN && process.env.AX_LOCAL_DIR;
let blobMod = null;
const blob = async () => blobMod || (blobMod = await import('@vercel/blob'));

const lp = p => path.join(LOCAL, p.replace(/[^\w./-]/g, '_'));

export async function readRaw(p) {
  if (LOCAL) { try { return await fs.readFile(lp(p)); } catch { return null; } }
  const { get } = await blob();
  const r = await get(p, { access: 'private', useCache: false }).catch(e => { if (/not.?found/i.test(String(e && (e.name + e.message)))) return null; throw e; });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}

export async function writeRaw(p, data, contentType = 'application/octet-stream') {
  if (LOCAL) { await fs.mkdir(path.dirname(lp(p)), { recursive: true }); await fs.writeFile(lp(p), data); return; }
  const { put } = await blob();
  await put(p, data, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType, cacheControlMaxAge: 60 });
}

export async function removeRaw(p) {
  if (LOCAL) { try { await fs.unlink(lp(p)); } catch {} return; }
  const { del } = await blob();
  try { await del(p); } catch {}
}

export async function getJSON(key, fallback) {
  const b = await readRaw(`data/${key}.json`);
  if (!b) return fallback;
  try { return JSON.parse(b.toString('utf8')); } catch { return fallback; }
}
export const putJSON = (key, obj) => writeRaw(`data/${key}.json`, Buffer.from(JSON.stringify(obj)), 'application/json; charset=utf-8');

export const putFile = (id, buf) => writeRaw(`files/${id}`, buf);
export const getFile = id => readRaw(`files/${id}`);
export const delFile = id => removeRaw(`files/${id}`);
