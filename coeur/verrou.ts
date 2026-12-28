// « Cette carte est ouverte ici » : un petit fichier avec le numéro du programme ET son heure de démarrage.
// Windows réutilise les numéros : seul, il désignerait un jour un programme qui n'a rien à voir.
import fs from 'node:fs'; import { randomUUID } from 'node:crypto'; import { spawnSync } from 'node:child_process'; import { Souci } from './erreurs.ts';
interface Marque { numero: number; depart?: number; jeton?: string }
const DEPART = Date.now() - process.uptime() * 1000, lit = (f: string): Marque | null => { try { const t = fs.readFileSync(f, 'utf8').trim(), j = JSON.parse(t); return typeof j === 'number' ? (j ? { numero: j } : null) : j?.numero ? j : null; } catch { return null; } }; // vide, abîmé, absent : personne
/** Heure de démarrage d'un programme, s'il tourne et si c'est bien le moteur de l'éditeur. null : il ne tourne plus. */
function departDe(n: number): number | null {
  try { process.kill(n, 0); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EPERM') return null; } if (n === process.pid) return DEPART;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$p=Get-Process -Id ${n} -ErrorAction SilentlyContinue; if($p){$p.ProcessName+'|'+([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds()}`], { windowsHide: true, timeout: 8000, encoding: 'utf8' }), [nom, t] = (r.stdout ?? '').trim().split('|');
  if (!nom) return r.status === 0 ? null : NaN; return /^node/i.test(nom) ? Number(t) : null;
}
export class Verrou {
  private f: string; private jeton = randomUUID();
  constructor(f: string, quandMeme = false) {
    this.f = f; const m = lit(f);
    if (m && !quandMeme) { const d = departDe(m.numero), memeProgramme = d !== null && (Number.isNaN(d) || (m.depart ? Math.abs(d - m.depart) < 5000 : d <= fs.statSync(f).mtimeMs + 1000)); // ancien fichier sans heure : le programme doit avoir démarré avant lui
      if (memeProgramme) throw new Souci('deja-ouverte', 'Cette carte est déjà ouverte dans une autre fenêtre de l’éditeur. Ferme l’autre fenêtre, ou choisis « Ouvrir quand même » : l’autre ne pourra alors plus rien changer sur cette carte.'); }
    const t = `${f}.${this.jeton}`; try { fs.writeFileSync(t, JSON.stringify({ numero: process.pid, depart: Math.round(DEPART), jeton: this.jeton } satisfies Marque)); fs.renameSync(t, f); } catch (e) { fs.rmSync(t, { force: true }); throw e; }
  }
  /** À vérifier avant chaque écriture : une autre fenêtre a pu reprendre la carte. */
  verifie() { const m = lit(this.f); if (m?.jeton && m.jeton !== this.jeton) throw new Souci('reprise-ailleurs', 'Cette carte a été reprise dans une autre fenêtre de l’éditeur. Rien n’a changé ici : continue dans l’autre fenêtre.'); }
  rend() { if (lit(this.f)?.jeton === this.jeton) fs.rmSync(this.f, { force: true }); }
}
