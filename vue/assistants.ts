// Assistants de paysage : ils proposent, la personne garde, change ou annule. Éteints par défaut.
import { S, faire, lis, message, nf, pl, propose, vf, type V3 } from './etat.ts';
let graine = 1; const ici = (): [number, number] => [S.cam.cible[0], S.cam.cible[2]];
/** Pose des rochers sur la pente nue, puis laisse garder, retirer ou essayer autrement. */
export async function habiller(centre = ici(), rayon = 40, tirage = 1): Promise<void> {
  message('Je cherche où poser des rochers...', 60000); let r: any; try { r = (await faire('paysage.habiller', { centre, rayon: Math.max(5, Math.min(150, rayon)), graine: tirage })).resultat; } catch { return; } if (!r.change) { message(r.raison); return; } graine = tirage;
  const part = Math.round((1 - r.penteNueApres / r.penteNueAvant) * 100); propose(`${pl(r.objets.length, 'rocher posé')} : ${part} % de la pente nue est couverte.${r.plafond ? ' C’est le maximum en une fois : garde, puis recommence pour la suite.' : ''}`, [['Garder', () => {}], ['Essayer autrement', async () => { await faire('historique.annuler'); await habiller(centre, rayon, tirage + 1); }], ['Retirer', () => faire('historique.annuler')]], 60000);
}
/** Toute la carte d'un coup : mêmes règles, mêmes choix. */
export async function habillerTout(tirage = 1): Promise<void> {
  message('Je cherche où poser des rochers sur toute la carte...', 60000); let r: any; try { r = (await faire('paysage.habiller', { partout: true, graine: tirage })).resultat; } catch { return; } if (!r.change) { message(r.raison); return; }
  await faire('selection.choisir', { objets: [] }); propose(`${pl(r.objets.length, 'rocher posé')} : ${Math.round((1 - r.penteNueApres / r.penteNueAvant) * 100)} % de la pente nue est couverte.${r.plafond ? ' C’est le maximum en une fois : garde, puis recommence pour la suite.' : ''}`, [['Garder', () => {}], ['Essayer autrement', async () => { await faire('historique.annuler'); await habillerTout(tirage + 1); }], ['Retirer', () => faire('historique.annuler')]], 60000);
}
/** Une île qui vient de naître, encore vide : on dit ce qui la finit en un clic, sans rien faire à sa place. */
export function finirIle(nature: () => unknown): void {
  propose('Ton île est prête, et vide. Un coup de main pour la finir ? Tout s’annule, et reste dans le menu Assistants.', [['Monuments et routes', () => peupler()], ['Rochers sur les falaises', () => habillerTout()], ['Voir arbres et minerais', nature], ['Non merci', () => {}]], 45000);
}
/** Des monuments et les routes qui les relient, là où la carte s'y prête. */
export async function peupler(tirage = 1): Promise<void> {
  message('Je cherche les meilleurs endroits, puis je lis les monuments dans le jeu. La première fois, compte quelques minutes.', 1e9); let r: any; try { r = (await faire('paysage.peupler', { tirage })).resultat; } catch { return; } await faire('selection.choisir', { objets: [] });
  propose(`${pl(r.monuments.length, 'monument')} et ${pl(r.routes.length, 'route')}, ${vf(r.longueur / 1000, 1)} km en tout.${r.sansRoute.length ? ` Sans route : ${r.monuments.filter((m: any) => r.sansRoute.includes(m.no)).map((m: any) => m.nom).slice(0, 3).join(', ')}.` : ''}`, [['Garder', () => {}], ['Essayer autrement', async () => { await faire('historique.annuler'); await peupler(tirage + 1); }], ['Retirer', () => faire('historique.annuler')]], 120000);
}
/** La pluie sur toute la carte : ravines dans les pentes, terre déposée en bas. */
export async function pluie(force = .35, tirage = 1): Promise<void> {
  message('La pluie tombe sur toute la carte...', 60000); let r: any; try { r = (await faire('sol.eroder', { partout: true, force, graine: tirage })).resultat; } catch { return; } if (!r.change) { message(r.pourquoi ?? 'Rien n’a bougé : ce sol est plat ou sous l’eau.'); return; } const refait = (f: number, t: number) => async () => { await faire('historique.annuler'); await pluie(f, t); };
  propose(`La pluie a creusé jusqu’à ${vf(r.baisseDe, 1)} m et déposé jusqu’à ${vf(r.monteDe, 1)} m.`, [['Garder', () => {}], ...(force < 1 ? [['Plus fort', refait(Math.min(1, force * 1.8), tirage)] as [string, () => Promise<void>]] : []), ['Essayer autrement', refait(force, tirage + 1)], ['Retirer', () => faire('historique.annuler')]], 60000);
}
export async function rivage(centre = ici(), rayon = 30): Promise<void> { try { const r = (await faire('paysage.plage', { points: [centre], rayon })).resultat; if (!r.change) { message(r.raison); return; } propose(`Rivage adouci sur ${nf(r.surface)} m². Regarde les objets autour.`, [['Garder', () => {}], ['Retirer', () => faire('historique.annuler')]], 60000); } catch { /* le refus est déjà affiché */ } }
export async function epouser(): Promise<void> { try { const L = (await faire('objet.epouser', { objets: S.choisis.slice(0, 500) })).resultat as any[], n = L.filter(q => q.change).length, reste = L.filter(q => q.change && q.resteEnterre > .35).length; message(n ? `${pl(n, 'objet')} ${n > 1 ? 'suivent' : 'suit'} la pente.${reste ? ` ${reste} rest${reste > 1 ? 'ent' : 'e'} pris dans une bosse : aplanis le sol dessous.` : ''} Ctrl+Z pour revenir.` : 'Rien à changer ici.'); } catch { /* idem */ } }
/** Après un coup de pinceau, si la personne l'a demandé : y a-t-il une falaise nue ici ? */
export async function apresPinceau(points: [number, number][], rayon: number): Promise<void> {
  if (!S.reg.propositions) return; const m: V3 = [0, 0, 0]; for (const p of points) { m[0] += p[0] / points.length; m[2] += p[1] / points.length; } const r = Math.min(150, rayon + Math.max(...points.map(p => Math.hypot(p[0] - m[0], p[1] - m[2]))) + 4);
  try { const q = await lis('carte.controler', { genres: ['falaise'], centre: m, rayon: r }); if (q.total) propose('Cette pente est raide et nue. Y mettre des rochers ?', [['Oui, propose', () => habiller([m[0], m[2]], r, graine)], ['Non', () => {}]]); } catch { /* une idée ne dérange jamais */ }
}
