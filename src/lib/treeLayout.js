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
  const gen = findGenerations(persons, byId);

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

    // Finn hvem i raden som hører sammen: partnere, skilte, og to personer som har barn sammen.
    const links = new Map(row.map((p) => [p.id, new Set()]));
    const link = (a, b) => {
      if (a !== b && links.has(a) && links.has(b)) {
        links.get(a).add(b);
        links.get(b).add(a);
      }
    };
    for (const p of row) link(p.id, p.spouse_id);
    for (const p of row) p.ex_partner_ids?.forEach((id) => link(p.id, id)); // skilte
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

// ---------- Hvilken rad hører hver person til? ----------
//
// Vi starter hos én person og følger slektsbåndene utover: foreldre står én rad
// over, barn én rad under, og partnere (også skilte) på samme rad. Da havner f.eks. mormor og
// farmor på samme rad, selv om den ene siden av slekta går lenger bakover.

function findGenerations(persons, byId) {
  const childrenOf = new Map(persons.map((p) => [p.id, []]));
  for (const c of persons) {
    for (const parentId of [c.parent1_id, c.parent2_id]) childrenOf.get(parentId)?.push(c.id);
  }

  // Hvem er skilt fra hvem? Kan være lagret hos bare den ene, så vi noterer det hos begge.
  const exesOf = new Map(persons.map((p) => [p.id, new Set()]));
  for (const p of persons) {
    for (const exId of p.ex_partner_ids || []) {
      if (!byId.has(exId)) continue; // personen er slettet
      exesOf.get(p.id).add(exId);
      exesOf.get(exId).add(p.id);
    }
  }

  const gen = new Map();
  for (const start of persons) {
    if (gen.has(start.id)) continue;
    gen.set(start.id, 0);
    const family = [start.id]; // alle som henger sammen med startpersonen
    for (let i = 0; i < family.length; i++) {
      const p = byId.get(family[i]);
      const g = gen.get(p.id);
      const visit = (id, row) => {
        if (!byId.has(id) || gen.has(id)) return;
        gen.set(id, row);
        family.push(id);
      };
      visit(p.spouse_id, g);
      exesOf.get(p.id).forEach((id) => visit(id, g));
      visit(p.parent1_id, g - 1);
      visit(p.parent2_id, g - 1);
      childrenOf.get(p.id).forEach((id) => visit(id, g + 1));
    }
    // Flytt familien slik at den eldste generasjonen havner på rad 0
    const top = Math.min(...family.map((id) => gen.get(id)));
    family.forEach((id) => gen.set(id, gen.get(id) - top));
  }

  // Noen ganger går det ikke helt opp (f.eks. hvis to fra ulike generasjoner får barn).
  // Da flytter vi folk nedover til alle barn står under foreldrene sine.
  for (let round = 0; round < persons.length + 2; round++) {
    let changed = false;
    for (const p of persons) {
      let g = gen.get(p.id);
      for (const parentId of [p.parent1_id, p.parent2_id]) {
        if (byId.has(parentId)) g = Math.max(g, gen.get(parentId) + 1);
      }
      if (byId.has(p.spouse_id)) g = Math.max(g, gen.get(p.spouse_id));
      for (const exId of exesOf.get(p.id)) g = Math.max(g, gen.get(exId));
      if (g !== gen.get(p.id)) {
        gen.set(p.id, g);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return gen;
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

// ---------- Hvor langt fra venstre kant skal hver gruppe stå? ----------
//
// Målene er i rem og må passe med klassene i FamilyTree.jsx.
export const CARD_WIDTH = 9; // w-36
const CARD_GAP = 2.5;        // gap-10, mellom to i samme gruppe
const UNIT_GAP = 3;          // minste avstand mellom to grupper

const unitWidth = (unit) => unit.length * (CARD_WIDTH + CARD_GAP) - CARD_GAP;
const average = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

// Gir én liste per rad med venstre kant for hver gruppe. Vi går opp og ned i treet
// noen ganger: barn trekkes mot midten under foreldrene, og foreldre mot midten over barna.
export function placeUnits(generations, persons) {
  const families = buildFamilies(persons);
  const center = new Map(); // personId -> midten av kortet
  const lefts = generations.map(() => []);

  const setRow = (r, xs) => {
    lefts[r] = xs;
    generations[r].forEach((unit, i) =>
      unit.forEach((p, k) => center.set(p.id, xs[i] + k * (CARD_WIDTH + CARD_GAP) + CARD_WIDTH / 2)));
  };

  // Start med alle gruppene tett i tett
  generations.forEach((units, r) => {
    let x = 0;
    setRow(r, units.map((unit) => {
      const left = x;
      x += unitWidth(unit) + UNIT_GAP;
      return left;
    }));
  });

  const middle = (ids) => average(ids.map((id) => center.get(id)));
  const moveRow = (r, wishesFor) => {
    const wanted = generations[r].map((unit, i) => {
      const wishes = wishesFor(new Set(unit.map((p) => p.id)));
      return lefts[r][i] + (wishes.length ? average(wishes) : 0);
    });
    setRow(r, spreadOut(wanted, generations[r].map(unitWidth)));
  };
  // Hvor langt vil gruppen flytte seg for å stå under foreldrene / over barna sine?
  const towardsParents = (ids) => families.flatMap((f) =>
    f.children.filter((id) => ids.has(id)).map((id) => middle(f.parents) - center.get(id)));
  const towardsChildren = (ids) => families
    .filter((f) => f.parents.some((id) => ids.has(id)))
    .map((f) => middle(f.children) - middle(f.parents));

  for (let round = 0; round < 12; round++) {
    for (let r = 1; r < generations.length; r++) moveRow(r, towardsParents);
    for (let r = generations.length - 2; r >= 0; r--) moveRow(r, towardsChildren);
  }

  // Flytt alt så det som står lengst til venstre starter på 0
  const min = Math.min(...lefts.flat());
  return lefts.map((row) => row.map((x) => x - min));
}

// Plasserer gruppene så nær ønsket plass som mulig uten at de overlapper eller bytter
// rekkefølge. Grupper som kolliderer, skyves like mye til hver side.
function spreadOut(wanted, widths) {
  let offset = 0;
  const offsets = widths.map((w) => {
    const o = offset;
    offset += w + UNIT_GAP;
    return o;
  });
  const blocks = []; // grupper som står helt inntil hverandre
  wanted.forEach((x, i) => {
    let block = { sum: x - offsets[i], count: 1 };
    while (blocks.length && blocks.at(-1).sum / blocks.at(-1).count > block.sum / block.count) {
      const prev = blocks.pop();
      block = { sum: prev.sum + block.sum, count: prev.count + block.count };
    }
    blocks.push(block);
  });
  return blocks.flatMap((b) => Array(b.count).fill(b.sum / b.count)).map((x, i) => x + offsets[i]);
}
