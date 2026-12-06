// « Zones de tir » : mini-cartes + conseils calculés à partir des positions publiées (data/buts.json).
// Fiche de match : où l'adversaire marque / où nous encaissons (et l'inverse quand c'est saisi).
// Fiche équipe : où l'équipe marque / où elle encaisse.
window.ZonesTir = (function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fr = x => x.toFixed(1).replace('.', ',');
  const pc = (a, b) => b ? Math.round(100 * a / b) : 0;
  const COUL = { EG: '#c62828', SUP: '#d97000', INF: '#7b1fa2' };
  const coul = b => COUL[(b.situation || 'EG').slice(0, 3)] || COUL.EG;
  const proche = b => b.distance <= 3.5 || (b.prof >= 0 && b.prof <= 9 && Math.abs(b.lat) <= 4.5);
  const loin = b => b.distance >= 10;
  const angle = b => b.prof >= 0 && !proche(b) && Math.abs(b.lat) > 4.5 && b.prof <= 16;
  const MIN = 8;
  const MIN_ACT = 9;                               // conseil sur l'action (réception, rebond…) : 9 buts à l'action connue au moins                                   // en dessous : pas de conseil, trop peu de buts
  const nomP = s => s;

  function buts(data, ab, sens) {
    return data.matchs.filter(m => m.analyse && m.analyse.equipe === ab && m.analyse.sens === sens)
      .flatMap(m => m.buts.filter(b => b.distance != null).map(b => ({ ...b, m })));
  }
  function mini(L, titre) {
    const W = 30, c = 15, bord = 8.5 - Math.sqrt(8.5 ** 2 - 4.5 ** 2);
    const rond = l => `<circle cx="${c + l}" cy="10" r="4.5" fill="none" stroke="#d33" stroke-width=".15"/><circle cx="${c + l}" cy="10" r=".3" fill="#d33"/>`;
    // demi-zone seulement (jusqu'à la ligne bleue) : c'est là que partent presque tous les tirs
    return `<figure class="zt-f"><svg viewBox="-.5 -.5 31 24.5" role="img" aria-label="${esc(titre)}">
      <path d="M0 23.5V8.5A8.5 8.5 0 0 1 8.5 0H21.5A8.5 8.5 0 0 1 30 8.5V23.5" fill="#f8fbff" stroke="#333" stroke-width=".25"/>
      <path d="M${bord} 4H${W - bord}" stroke="#d33" stroke-width=".18"/><path d="M0 22.86H${W}" stroke="#27c" stroke-width=".35"/>
      <path d="M${c - 1.83} 4A1.83 1.83 0 0 0 ${c + 1.83} 4Z" fill="#cfe4ff" stroke="#27c" stroke-width=".12"/>
      <path d="M${c - .915} 4V3H${c + .915}V4" fill="none" stroke="#d33" stroke-width=".2"/>${rond(-7)}${rond(7)}
      <rect x="${c - 4.5}" y="4" width="9" height="9" fill="#c62828" opacity=".05" stroke="#c62828" stroke-opacity=".35" stroke-width=".1" stroke-dasharray=".4 .3"/>
      ${L.map(b => `<circle cx="${Math.max(.5, Math.min(29.5, c + b.lat))}" cy="${Math.max(.5, Math.min(23, 4 + b.prof))}" r=".6" fill="${coul(b)}" stroke="#fff" stroke-width=".15"><title>${esc(b.buteur)} · ${fr(b.distance)} m</title></circle>`).join('')}
    </svg><figcaption>${esc(titre)} <small>(${L.length})</small></figcaption></figure>`;
  }
  // profil d'un ensemble de buts : zones, tiers, côté, actions, buteurs
  function profil(L) {
    const n = L.length, act = L.filter(b => b.action && b.action !== 'autre');
    const tiers = [1, 2, 3].map(p => L.filter(b => b.periode === p).length);
    const g = L.filter(b => b.lat > 1.5).length, d = L.filter(b => b.lat < -1.5).length;   // carte : lat > 0 = droite de la carte = gauche du gardien
    const par = {};
    L.forEach(b => (par[b.buteur] = par[b.buteur] || []).push(b));
    const medD = f => { const d = L.filter(f).map(b => b.distance).sort((a, b) => a - b), k = d.length; return k ? (k % 2 ? d[(k - 1) / 2] : (d[k / 2 - 1] + d[k / 2]) / 2) : null; };
    return { medG: medD(b => b.lat > 1.5), medDr: medD(b => b.lat < -1.5), n, proche: L.filter(proche).length, loin: L.filter(loin).length, angle: L.filter(angle).length, tiers,
      gaucheG: g, droiteG: d, act: act.length, reception: act.filter(b => /réception/.test(b.action)).length, rebond: act.filter(b => b.action === 'rebond').length,
      eg: L.filter(b => (b.situation || '').startsWith('EG')).length, buteurs: Object.entries(par).filter(([, v]) => v.length >= 3).sort((a, b) => b[1].length - a[1].length) };
  }
  const med = a => { const s = [...a].sort((x, y) => x - y), k = s.length; return k % 2 ? s[(k - 1) / 2] : (s[k / 2 - 1] + s[k / 2]) / 2; };
  function joueurs(P) {
    return P.buteurs.map(([nom, v]) => {
      const m = med(v.map(b => b.distance)), num = v[0].numero ? 'n°' + v[0].numero + ' ' : '';
      return m <= 4.5 ? `${num}${nomP(nom)} (${v.length} buts, à ${fr(m)} m de la cage en médiane : devant le but)`
        : m >= 10 ? `${num}${nomP(nom)} (${v.length} buts, à ${fr(m)} m en médiane : tir de loin)` : `${num}${nomP(nom)} (${v.length} buts, ${fr(m)} m en médiane)`;
    });
  }
  // côté préféré (vu du gardien) : au moins 45 % des buts du même côté et 1,7 fois plus que de l'autre (12 buts au moins)
  function coteGardien(P, deQui) {
    const cg = P.gaucheG, cd = P.droiteG, g = cg >= cd, m = Math.max(cg, cd), o = Math.min(cg, cd);
    if (P.n < 12 || cg + cd < 10 || m / P.n < .45 || m < 1.7 * Math.max(o, 1)) return null;
    const med = g ? P.medG : P.medDr, autre = g ? P.medDr : P.medG;
    const loin = med != null && autre != null && med >= autre + 2 ? ` et de plus loin (${fr(med)} m en médiane contre ${fr(autre)} m)` : med != null ? ` (${fr(med)} m en médiane)` : '';
    return [`Côté ${g ? 'gauche' : 'droit'} du gardien`, `${m} des ${P.n} buts ${deQui} partent à la ${g ? 'gauche' : 'droite'} du gardien (vu de la cage) contre ${o} de l'autre côté${loin} : à montrer au gardien, ${g ? 'côté mitaine pour un gardien qui attrape de la main gauche' : 'côté bouclier pour un gardien qui attrape de la main gauche'}.`];
  }
  // conseils défensifs : A = où l'adversaire marque, B = où nous encaissons
  function conseilsDefense(A, B, nO, nB) {
    const r = [];
    if (A.n < MIN) return r;
    if (A.proche / A.n >= .6) r.push(['v', 'Fermer l\'enclave et le devant de cage',
      `${pc(A.proche, A.n)} % des buts de ${nO} partent de moins de 9 m dans l'axe (${A.proche} sur ${A.n}), seulement ${A.loin} de 10 m ou plus et ${A.angle} d'un angle fermé.` +
      (B && B.n >= MIN ? ` ${nB} encaisse ${pc(B.proche, B.n)} % de ses buts dans cette zone et ${B.loin} de loin : ce n'est pas l'arme de ${nO}.` : '')]);
    else if (A.loin / A.n >= .35) r.push(['v', 'Gêner les tirs de loin', `${pc(A.loin, A.n)} % des buts de ${nO} partent de 10 m ou plus (${A.loin} sur ${A.n}) : fermer les lignes de tir, bloquer, masquer le moins possible le gardien.`]);
    if (A.act >= MIN_ACT && A.reception / A.act >= .35) r.push(['v', 'Couper les passes vers l\'enclave', `${A.reception} des ${A.act} buts dont l'action est connue sont des tirs sur réception : rester entre le passeur et l'enclave plutôt que monter sur le porteur.`]);
    if (A.act >= MIN_ACT && A.rebond / A.act >= .3) r.push(['v', 'Dégager les rebonds', `${A.rebond} des ${A.act} buts dont l'action est connue viennent d'un rebond.`]);
    const tm = Math.max(...A.tiers), tp = A.tiers.indexOf(tm) + 1;
    if (A.n >= 10 && tm / A.n >= .45) r.push(['v', `Vigilance au ${tp === 1 ? '1er' : tp + 'e'} tiers`, `${tm} des ${A.n} buts de ${nO} tombent au ${tp === 1 ? '1er' : tp + 'e'} tiers.` + (tp === 2 ? ' Au 2e, le banc est loin de la zone défensive : présences courtes, ne pas changer en zone défensive.' : '')]);
    const cote = coteGardien(A, `de ${nO}`);
    if (cote) r.push(['a', cote[0], cote[1]]);
    const J = joueurs(A);
    if (J.length) r.push(['v', 'Leurs buteurs et leur zone', J.join(' ; ') + '.']);
    if (A.eg / A.n >= .85) r.push(['a', 'Danger surtout à 5 contre 5', `${A.eg} des ${A.n} buts de ${nO} sont marqués à égalité numérique.`]);
    return r;
  }
  // conseils offensifs : C = où l'adversaire encaisse, E = où nous marquons
  function conseilsAttaque(C, E, nO, nB) {
    const r = [];
    if (!C || C.n < MIN) return r;
    if (C.proche / C.n >= .6) r.push(['e', 'Aller au filet', `${nO} encaisse ${pc(C.proche, C.n)} % de ses buts devant la cage ou dans l'enclave (${C.proche} sur ${C.n}).` + (E && E.n >= MIN ? ` ${nB} marque ${pc(E.proche, E.n)} % de ses buts dans cette zone.` : '')]);
    if (C.loin / C.n >= .3) r.push(['e', 'Tirer de loin', `${pc(C.loin, C.n)} % des buts encaissés par ${nO} partent de 10 m ou plus : mettre du monde devant le gardien et tirer.`]);
    if (C.act >= MIN_ACT && C.rebond / C.act >= .3) r.push(['e', 'Suivre les tirs', `${C.rebond} des ${C.act} buts encaissés par ${nO} (action connue) viennent d'un rebond.`]);
    if (C.act >= MIN_ACT && C.reception / C.act >= .35) r.push(['e', 'Jeu de passes latérales', `${C.reception} des ${C.act} buts encaissés par ${nO} (action connue) sont des tirs sur réception.`]);
    return r;
  }
  const bloc = r => r.length ? `<div class="pts">${r.map(([t, ti, x]) => `<div class="ptc ${t}"><b>${t === 'e' ? '▲' : '⚠'} ${esc(ti)}</b><p>${esc(x)}</p></div>`).join('')}</div>` : '';
  const pied = (n, maj) => `<p class="note">Positions pointées à la main sur la vidéo (précision environ 1 m), ${n} buts au total. Rectangle pointillé : enclave (moins de 9 m, dans l'axe). Point orange : supériorité du tireur, violet : infériorité. Tendances sur peu de buts, à confirmer à la vidéo. Mis à jour le ${esc(maj)}.</p>`;

  // fiche de match : B = nous (Brest), O = adversaire
  function fiche(el, data, ab, nB, abO, nO) {
    const A = buts(data, abO, 'marques'), B = buts(data, ab, 'encaisses'), C = buts(data, abO, 'encaisses'), E = buts(data, ab, 'marques');
    if (!A.length && !C.length) { el.remove(); return; }
    const PA = profil(A), PB = profil(B), PC = profil(C), PE = profil(E);
    const def = conseilsDefense(PA, PB, nO, nB), att = conseilsAttaque(PC, PE, nO, nB);
    const cartes = [A.length && mini(A, `Où ${nO} marque`), B.length && mini(B, `Où ${nB} encaisse`), C.length && mini(C, `Où ${nO} encaisse`), E.length && mini(E, `Où ${nB} marque`)].filter(Boolean);
    el.innerHTML = `<h2>Zones de tir <span class="badge b-p">partiel</span> <small class="muted">vidéo</small></h2>
      <div class="zt-c">${cartes.join('')}</div>${bloc(att)}${bloc(def)}${!def.length && !att.length ? `<p class="muted">Pas encore assez de buts placés pour des conseils (${MIN} au moins).</p>` : ''}
      ${pied(A.length + B.length + C.length + E.length, data.maj)}`;
  }
  // fiche équipe : où elle marque, où elle encaisse
  function equipe(el, data, ab, nom) {
    const A = buts(data, ab, 'marques'), C = buts(data, ab, 'encaisses');
    if (!A.length && !C.length) { el.remove(); return; }
    const PA = profil(A), PC = profil(C), r = [];
    if (PA.n >= MIN) r.push(['e', 'Où elle marque', `${pc(PA.proche, PA.n)} % de ses buts partent de moins de 9 m dans l'axe, ${PA.loin} de 10 m ou plus, ${PA.angle} d'un angle fermé.` + (joueurs(PA).length ? ' Buteurs : ' + joueurs(PA).join(' ; ') + '.' : '')]);
    const ct = coteGardien(PA, 'marqués');
    if (ct) r.push(['a', ct[0], ct[1]]);
    if (PC.n >= MIN) r.push(['v', 'Où elle encaisse', `${pc(PC.proche, PC.n)} % des buts encaissés partent de moins de 9 m dans l'axe, ${PC.loin} de 10 m ou plus, ${PC.angle} d'un angle fermé. Par tiers : ${PC.tiers.join(' / ')}.`]);
    el.innerHTML = `<h2>Zones de tir <span class="badge b-p">partiel</span> <small class="muted">vidéo</small></h2>
      <div class="zt-c">${[A.length && mini(A, `Où ${nom} marque`), C.length && mini(C, `Où ${nom} encaisse`)].filter(Boolean).join('')}</div>${bloc(r)}${pied(A.length + C.length, data.maj)}`;
  }
  // axes de progression de notre équipe d'après les buts placés (sans nommer de joueur) ; recalculés à chaque publication
  function axes(data, ab) {
    const C = buts(data, ab, 'encaisses'), E = buts(data, ab, 'marques'), tous = data.matchs.flatMap(m => m.buts.filter(b => b.distance != null));
    const r = [], PC = profil(C), PE = profil(E), PT = profil(tous);
    const connue = L => L.filter(b => b.action && b.action !== 'autre'), part = (a, b) => b ? a / b : 0;
    const direct = L => connue(L).filter(b => b.action === 'tir direct').length, devant = L => connue(L).filter(b => b.action === 'rebond' || b.action === 'déviation').length;
    const per = p => p === 1 ? '1er' : p + 'e';
    if (PC.n >= MIN) {
      const ac = connue(C).length, dC = direct(C), at = connue(tous).length, dT = direct(tous);
      if (ac >= MIN_ACT && part(dC, ac) >= .65 && part(dC, ac) > part(dT, at) + .1) {
        const poignet = C.filter(b => /poignet/.test(b.geste || '')).length, gk = C.filter(b => b.geste).length;
        r.push(['Buts encaissés sur tir direct', `${dC} des ${ac} buts encaissés dont l'action est connue viennent d'un tir direct, sans rebond ni passe juste avant (${pc(dC, ac)} %, contre ${pc(dT, at)} % sur l'ensemble des buts placés)${gk >= 6 ? `, ${poignet} sur ${gk} au tir du poignet` : ''}. Pistes : pression sur le porteur avant qu'il arme, fermer les lignes de tir, placement et angle du gardien.`]);
      }
      if (PC.proche / PC.n >= Math.max(.6, PT.proche / PT.n + .05)) r.push(['Protéger l\'enclave', `${pc(PC.proche, PC.n)} % des buts encaissés partent de moins de 9 m dans l'axe (${PC.proche} sur ${PC.n}), contre ${pc(PT.proche, PT.n)} % sur l'ensemble des buts placés. Pistes : sortir le joueur adverse du devant de cage, couvrir le slot plutôt que le porteur.`]);
      if (PC.loin / PC.n >= .25) {
        const ec = C.filter(b => b.distance >= 10 && b.ecran).length;
        r.push(['Buts encaissés de loin', `${PC.loin} des ${PC.n} buts encaissés partent de 10 m ou plus (${pc(PC.loin, PC.n)} %, ${pc(PT.loin, PT.n)} % sur l'ensemble des buts placés)${ec ? `, dont ${ec} avec un écran` : ''}. Pistes : bloquer les tirs de la ligne bleue, dégager la vue du gardien.`]);
      }
      if (PC.act >= MIN_ACT && PC.rebond / PC.act >= .25) r.push(['Rebonds', `${PC.rebond} des ${PC.act} buts encaissés (action connue) viennent d'un rebond : contrôle des rebonds par le gardien, dégagement immédiat de la zone devant la cage.`]);
      if (PC.act >= MIN_ACT && PC.reception / PC.act >= .3) r.push(['Passes vers l\'enclave', `${PC.reception} des ${PC.act} buts encaissés (action connue) sont des tirs sur réception : rester entre le passeur et l'enclave, surveiller le côté faible.`]);
      const tm = Math.max(...PC.tiers), tp = PC.tiers.indexOf(tm) + 1;
      if (PC.n >= 10 && tm / PC.n >= .4) r.push([`Buts encaissés au ${per(tp)} tiers`, `${tm} des ${PC.n} buts encaissés placés sur la vidéo tombent au ${per(tp)} tiers (${PC.tiers.map((x, i) => `${per(i + 1)} : ${x}`).join(', ')}).` + (tp === 3 ? ' Pistes : présences plus courtes et rotation des lignes en fin de match, gestion du score.' : tp === 2 ? ' Au 2e tiers, le banc est loin de la zone défensive : changements rapides, ne pas changer en zone défensive.' : ' Pistes : entrée dans le match, premières présences.')]);
      const cg = PC.gaucheG, cd = PC.droiteG;
      if (cg + cd >= 12 && Math.max(cg, cd) >= 2 * Math.min(cg, cd)) r.push([`Côté ${cg > cd ? 'gauche' : 'droit'} du gardien`, `${Math.max(cg, cd)} buts encaissés à sa ${cg > cd ? 'gauche' : 'droite'} contre ${Math.min(cg, cd)} de l'autre côté (vu du gardien) : à travailler avec le gardien.`]);
    }
    if (PE.n >= MIN) {
      const ae = connue(E).length, dv = devant(E);
      if (PE.proche / PE.n < .5) r.push(['Aller davantage au filet', `Seulement ${pc(PE.proche, PE.n)} % des buts marqués partent de moins de 9 m dans l'axe (${pc(PT.proche, PT.n)} % sur l'ensemble des buts placés).`]);
      if (ae >= MIN_ACT && part(dv, ae) < .15) r.push(['Présence devant le gardien', `${dv} des ${ae} buts marqués (action connue) viennent d'un rebond ou d'une déviation : suivre les tirs, mettre un joueur devant la cage.`]);
      if (PE.n >= 15 && PE.loin / PE.n < .1) r.push(['Tirer de loin plus souvent', `${PE.loin} des ${PE.n} buts marqués partent de 10 m ou plus : les tirs de la ligne bleue avec du trafic devant sont peu exploités.`]);
      const tmin = Math.min(...PE.tiers), tq = PE.tiers.indexOf(tmin) + 1;
      if (PE.n >= 15 && tmin / PE.n <= .2) r.push([`Peu de buts marqués au ${per(tq)} tiers`, `${PE.tiers.map((x, i) => `${per(i + 1)} : ${x}`).join(', ')} (buts marqués placés sur la vidéo).`]);
    }
    const resume = PE.n >= MIN ? `Attaque : ${pc(PE.proche, PE.n)} % des ${PE.n} buts marqués partent de moins de 9 m dans l'axe, ${devant(E)} viennent d'un rebond ou d'une déviation, ${PE.loin} de 10 m ou plus.` : '';
    return { axes: r, resume, n: PC.n + PE.n, maj: data.maj };
  }
  let cache = null;
  function donnees() {
    if (!cache) cache = fetch('data/buts.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
    return cache;
  }
  return { fiche, equipe, donnees, axes };
})();
