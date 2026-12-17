// Regner ut hvordan treet skal tegnes: hvilken generasjon (rad) hver person
// hører til, og i hvilken rekkefølge de står i raden.
//
// Resultatet er en liste med rader. Hver rad er en liste med "enheter",
// og en enhet er enten én person eller et ektepar som står ved siden av hverandre.
//   [ [ [farmor, farfar], [mormor, morfar] ],   <- generasjon 0
//     [ [mamma, pappa] ],                        <- generasjon 1
//     [ [deg], [søster] ] ]                      <- generasjon 2

export function buildGenerations(persons) {
  const byId = new Map(persons.map((p) => [p.id, p]));
  const gen = new Map(persons.map((p) => [p.id, 0]));

  // 1) Finn generasjon: barn står én rad under foreldrene sine,
  //    og ektefeller står på samme rad. Vi gjentar til ingenting endrer seg.
  for (let round = 0; round < persons.length + 2; round++) {
    let changed = false;
    for (const p of persons) {
      let g = gen.get(p.id);
      for (const parentId of [p.parent1_id, p.parent2_id]) {
        if (byId.has(parentId)) g = Math.max(g, gen.get(parentId) + 1);
      }
      if (byId.has(p.spouse_id)) g = Math.max(g, gen.get(p.spouse_id));
      if (g !== gen.get(p.id)) {
        gen.set(p.id, g);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // 1b) Personer uten foreldre i treet (f.eks. en som har giftet seg inn)
  //     flyttes ned slik at de står rett over sine egne barn.
  for (let round = 0; round < persons.length + 2; round++) {
    let changed = false;
    for (const p of persons) {
      if (byId.has(p.parent1_id) || byId.has(p.parent2_id)) continue;
      const kids = persons.filter((c) => c.parent1_id === p.id || c.parent2_id === p.id);
      let g = gen.get(p.id);
      if (kids.length) g = Math.max(g, Math.min(...kids.map((c) => gen.get(c.id))) - 1);
      if (byId.has(p.spouse_id)) g = Math.max(g, gen.get(p.spouse_id));
      if (g !== gen.get(p.id)) {
        gen.set(p.id, g);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // 2) Fordel personene på rader
  const rowCount = Math.max(0, ...gen.values()) + 1;
  const rows = Array.from({ length: rowCount }, () => []);
  for (const p of persons) rows[gen.get(p.id)].push(p);

  // 3) Sorter hver rad slik at barn havner under foreldrene sine
  const position = new Map(); // personId -> x-plass i sin rad
  const result = [];

  rows.forEach((row) => {
    // Gjennomsnittlig plass til foreldrene i raden over (Infinity = ingen foreldre i treet)
    const parentPos = (p) => {
      const xs = [p.parent1_id, p.parent2_id].filter((id) => position.has(id)).map((id) => position.get(id));
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : Infinity;
    };
    const byParentsThenAge = (a, b) =>
      parentPos(a) - parentPos(b) || (a.birth_date || '9999').localeCompare(b.birth_date || '9999');

    // Finn hvem i raden som hører sammen: partnere, og to personer som har barn sammen.
    const links = new Map(row.map((p) => [p.id, new Set()]));
    const link = (a, b) => {
      if (a !== b && links.has(a) && links.has(b)) {
        links.get(a).add(b);
        links.get(b).add(a);
      }
    };
    for (const p of row) link(p.id, p.spouse_id);
    for (const c of persons) link(c.parent1_id, c.parent2_id);

    // Hver gruppe som henger sammen blir én enhet, lagt ut som en kjede.
    // F.eks. Martha – John – Anne Mette: John i midten, med hver partner på hver side.
    const byId = new Map(row.map((p) => [p.id, p]));
    const used = new Set();
    const units = [];
    for (const start of [...row].sort(byParentsThenAge)) {
      if (used.has(start.id)) continue;
      // Finn hele gruppen
      const group = [];
      const stack = [start.id];
      used.add(start.id);
      while (stack.length) {
        const id = stack.pop();
        group.push(byId.get(id));
        for (const n of links.get(id)) if (!used.has(n)) { used.add(n); stack.push(n); }
      }
      units.push(orderGroup(group, links, byParentsThenAge));
    }

    // Sorter enhetene etter hvor foreldrene deres står
    const unitPos = (unit) => {
      const xs = unit.map(parentPos).filter((x) => x !== Infinity);
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : Infinity;
    };
    units.sort((a, b) => unitPos(a) - unitPos(b) || byParentsThenAge(a[0], b[0]));

    let x = 0;
    units.flat().forEach((p) => position.set(p.id, x++));
    if (units.length) result.push(units);
  });

  // 4) Prøv å flytte grupper rundt så færrest mulig streker krysser hverandre
  return reduceCrossings(result, persons);
}

// ---------- Færre kryssende streker ----------
//
// Vi prøver å flytte hver gruppe til alle mulige plasser i raden sin (og snu den),
// sorterer radene under på nytt, og teller hvor mange barnestreker som krysser.
// Den beste plasseringen beholdes. For store trær hopper vi over dette, så appen ikke blir treg.

function reduceCrossings(rows, persons) {
  if (persons.length > 150 || rows.length < 2) return rows;

  const rowOf = new Map();
  rows.forEach((units, r) => units.flat().forEach((p) => rowOf.set(p.id, r)));

  // Én strek per forelder -> barn. `family` brukes så søsken-streker ikke telles som kryss.
  const edges = [];
  for (const c of persons) {
    const family = [c.parent1_id, c.parent2_id].sort().join('+');
    for (const parent of [c.parent1_id, c.parent2_id]) {
      if (rowOf.has(parent)) edges.push({ parent, child: c.id, family });
    }
  }

  const positions = (rs) => {
    const pos = new Map();
    rs.forEach((units) => units.flat().forEach((p, i) => pos.set(p.id, i)));
    return pos;
  };

  const countCrossings = (rs) => {
    const pos = positions(rs);
    let count = 0;
    for (let i = 0; i < edges.length; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        const a = edges[i];
        const b = edges[j];
        if (a.family === b.family) continue;
        if (rowOf.get(a.child) !== rowOf.get(b.child) || rowOf.get(a.parent) !== rowOf.get(b.parent)) continue;
        if ((pos.get(a.parent) - pos.get(b.parent)) * (pos.get(a.child) - pos.get(b.child)) < 0) count++;
      }
    }
    return count;
  };

  // Sorter radene fra `from` og nedover etter hvor foreldrene står (som i steg 3)
  const resortBelow = (rs, from) => {
    const result = rs.map((units) => units.map((u) => [...u]));
    for (let r = Math.max(1, from); r < result.length; r++) {
      const pos = positions(result.slice(0, r));
      const parentPos = (p) => {
        const xs = [p.parent1_id, p.parent2_id].filter((id) => pos.has(id)).map((id) => pos.get(id));
        return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
      };
      const units = result[r].map((u) => {
        // Snu gruppen hvis den som har foreldre lengst til høyre står først
        const first = parentPos(u[0]);
        const last = parentPos(u[u.length - 1]);
        return first !== null && last !== null && first > last ? [...u].reverse() : u;
      });
      const key = (u) => {
        const xs = u.map(parentPos).filter((x) => x !== null);
        return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : Infinity;
      };
      result[r] = units
        .map((u, i) => ({ u, i, k: key(u) }))
        .sort((a, b) => (a.k === b.k ? a.i - b.i : a.k - b.k))
        .map((x) => x.u);
    }
    return result;
  };

  let best = rows;
  let bestScore = countCrossings(best);

  for (let round = 0; round < 3 && bestScore > 0; round++) {
    let improved = false;
    for (let r = 0; r < best.length; r++) {
      for (let i = 0; i < best[r].length; i++) {
        const unit = best[r][i];
        const without = best[r].filter((_, k) => k !== i);
        const variants = unit.length > 1 ? [unit, [...unit].reverse()] : [unit];
        for (let at = 0; at <= without.length; at++) {
          for (const v of variants) {
            const candidate = [...best];
            candidate[r] = [...without.slice(0, at), v, ...without.slice(at)];
            const tried = resortBelow(candidate, r + 1);
            const score = countCrossings(tried);
            if (score < bestScore) {
              best = tried;
              bestScore = score;
              improved = true;
            }
          }
        }
      }
    }
    if (!improved) break;
  }
  return best;
}

// Legger en gruppe personer på rad slik at de som hører sammen står ved siden av hverandre.
function orderGroup(group, links, compare) {
  if (group.length <= 2) return [...group].sort(compare);
  const byId = new Map(group.map((p) => [p.id, p]));
  const degree = (p) => links.get(p.id).size;

  // Vanligst: en kjede (ingen har mer enn to partnere/medforeldre). Gå fra den ene enden.
  if (group.every((p) => degree(p) <= 2)) {
    const ends = group.filter((p) => degree(p) <= 1).sort(compare);
    let current = ends[0] || [...group].sort(compare)[0];
    const chain = [];
    const seen = new Set();
    while (current && !seen.has(current.id)) {
      chain.push(current);
      seen.add(current.id);
      const next = [...links.get(current.id)].find((id) => !seen.has(id));
      current = next && byId.get(next);
    }
    return chain;
  }

  // Ellers: personen med flest partnere i midten, partnerne fordelt på hver side
  const hub = [...group].sort((a, b) => degree(b) - degree(a))[0];
  const partners = [...links.get(hub.id)].map((id) => byId.get(id)).sort(compare);
  const half = Math.ceil(partners.length / 2);
  const rest = group.filter((p) => p !== hub && !partners.includes(p));
  return [...partners.slice(0, half), hub, ...partners.slice(half), ...rest];
}

// Lager listen over streker fra foreldre ned til barn.
// Barn med samme foreldrepar samles, så vi tegner én "gaffel" per familie.
export function buildFamilies(persons) {
  const ids = new Set(persons.map((p) => p.id));
  const families = new Map();
  for (const child of persons) {
    const parents = [child.parent1_id, child.parent2_id].filter((id) => ids.has(id)).sort();
    if (parents.length === 0) continue;
    const key = parents.join('+');
    if (!families.has(key)) families.set(key, { parents, children: [] });
    families.get(key).children.push(child.id);
  }
  return [...families.values()];
}
