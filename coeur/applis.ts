// Brancher l'application Claude sans terminal : une extension (.mcpb) fabriquée sur place, à glisser dans sa fenêtre. Elle relaie vers l'éditeur ouvert sur ce PC.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { spawn } from 'node:child_process'; import { CACHE, DONNEES } from './lieux.ts';

/** Une archive zip sans compression : assez petite pour s'en passer. */
export function zip(L: [string, Buffer][]) {
  const corps: Buffer[] = [], table: Buffer[] = []; let ou = 0;
  for (const [nom, d] of L) { const n = Buffer.from(nom), h = Buffer.alloc(30), c = Buffer.alloc(46), crc = zlib.crc32(d); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(ou, 42); corps.push(h, n, d); table.push(c, n); ou += 30 + n.length + d.length; }
  const t = Buffer.concat(table), f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(L.length, 8); f.writeUInt16LE(L.length, 10); f.writeUInt32LE(t.length, 12); f.writeUInt32LE(ou, 16); return Buffer.concat([...corps, t, f]);
}
/** Le relais : Claude le lance avec son propre Node. Éditeur fermé, il garde la liste des commandes et dit d'ouvrir l'éditeur. */
const RELAIS = `'use strict';
const fs = require('fs'), path = require('path'), readline = require('readline'), http = require('http'), C = JSON.parse(fs.readFileSync(path.join(__dirname, 'reglages.json'), 'utf8'));
const port = () => { try { return Number(fs.readFileSync(C.adresse, 'utf8').trim()) || 28140; } catch { return 28140; } };
const demande = m => new Promise((ok, non) => { const d = JSON.stringify(m), q = http.request({ host: '127.0.0.1', port: port(), path: '/mcp', method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'content-length': Buffer.byteLength(d) } }, r => { const L = []; r.on('data', x => L.push(x)); r.on('end', () => { try { const t = Buffer.concat(L).toString(); ok(t ? JSON.parse(t) : null); } catch (e) { non(e); } }); }); q.on('error', non); q.end(d); });
const dis = m => process.stdout.write(JSON.stringify(m) + '\\n');
readline.createInterface({ input: process.stdin }).on('line', async l => { let m; try { m = JSON.parse(l); } catch { return; } if (m.id === undefined) return; const rend = result => dis({ jsonrpc: '2.0', id: m.id, result });
  if (m.method === 'initialize') return rend({ protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: C.info, instructions: C.instructions }); if (m.method === 'ping') return rend({});
  try { const r = await demande(m); if (r) dis({ ...r, id: m.id }); else throw 0; } catch { if (m.method === 'tools/list') rend({ tools: C.outils }); else if (m.method === 'tools/call') rend({ isError: true, content: [{ type: 'text', text: C.ferme }] }); else dis({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: C.ferme } }); } });
`;
/** « demande » interroge le connecteur de l'éditeur lui-même : même liste, même langue que pour les autres IA. */
export async function extensionClaude(demande: (m: object) => Promise<any>, version: string, T: (t: string) => string, dossier = DONNEES) {
  const init = (await demande({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'arpent', version } } })).result, outils = (await demande({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })).result.tools;
  const manifeste = { manifest_version: '0.3', name: 'arpent-rust-editor', display_name: 'Arpent Rust Editor', version, description: T('Construis ta carte Rust avec Claude, dans l’éditeur ouvert sur ton PC.'), author: { name: 'Arpent Rust Editor' }, server: { type: 'node', entry_point: 'relais.js', mcp_config: { command: 'node', args: ['${__dirname}/relais.js'], env: {} } }, tools_generated: true, compatibility: { platforms: ['win32'] } };
  const j = (x: object) => Buffer.from(JSON.stringify(x, null, 1)), f = path.join(dossier, 'Arpent pour Claude.mcpb'); fs.mkdirSync(dossier, { recursive: true });
  fs.writeFileSync(f, zip([['manifest.json', j(manifeste)], ['relais.js', Buffer.from(RELAIS)], ['reglages.json', j({ adresse: path.join(CACHE, 'adresse.txt'), info: init.serverInfo, instructions: init.instructions, outils, ferme: T('Arpent Rust Editor n’est pas ouvert. Demande à l’utilisateur de l’ouvrir, puis recommence.') })]])); return f;
}
export const montre = (f: string) => { spawn('explorer.exe', ['/select,' + f], { detached: true, stdio: 'ignore' }).unref(); };
