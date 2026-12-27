import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildFamilies, buildGenerations, placeUnits } from '../lib/treeLayout';
import { fullName, lifeSpan } from '../lib/people';
import Avatar from './Avatar';
import ZoomPan from './ZoomPan';

// Hver familie (foreldrepar + barn) får sin egen farge på strekene,
// så det er lett å se hvilke barn som hører til hvilke foreldre.
const FAMILY_COLORS = ['#15803d', '#2563eb', '#9333ea', '#0891b2', '#c2410c', '#be185d', '#4d7c0f', '#4f46e5'];

// Strekene mellom to partnere. Gift = hel, samboer = stiplet, kjæreste = prikket,
// skilt = grå (med to skråstreker over), bare barn sammen = tynn grå.
const PARTNER_LINES = {
  married: { stroke: '#b45309', strokeOpacity: 0.7, strokeWidth: 3 },
  cohabitant: { stroke: '#b45309', strokeOpacity: 0.7, strokeWidth: 3, strokeDasharray: '6 4' },
  dating: { stroke: '#b45309', strokeOpacity: 0.7, strokeWidth: 3, strokeDasharray: '2 5', strokeLinecap: 'round' },
  divorced: { stroke: '#57534e', strokeOpacity: 0.8, strokeWidth: 2 },
  coparent: { stroke: '#14532d', strokeOpacity: 0.35, strokeWidth: 2 },
};

// To små skråstreker (//), det vanlige tegnet for skilsmisse i slektstrær
const slashes = (x, y) => ({
  d: `M ${x - 5} ${y + 7} L ${x + 1} ${y - 7} M ${x} ${y + 7} L ${x + 6} ${y - 7}`,
  partner: 'divorced',
});

// Tegner treet: én rad per generasjon, og streker fra foreldre til barn.
// Strekene tegnes i en SVG som ligger bak kortene. Vi måler hvor hvert kort
// havnet på skjermen, og regner ut strekene fra det.
export default function FamilyTree({ persons, onSelect }) {
  const generations = useMemo(() => buildGenerations(persons), [persons]);
  const lefts = useMemo(() => placeUnits(generations, persons), [generations, persons]);
  const families = useMemo(() => buildFamilies(persons), [persons]);

  const containerRef = useRef(null);
  const cardRefs = useRef({}); // personId -> DOM-elementet til kortet
  const [lines, setLines] = useState({ paths: [], size: { w: 0, h: 0 } });

  useLayoutEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      if (!container) return;
      // Finn boksen til et kort, relativt til containeren.
      // Vi bruker offsetLeft/offsetTop (ikke getBoundingClientRect), fordi de
      // ikke påvirkes av zoom, så strekene blir riktige uansett zoomnivå.
      const box = (id) => {
        let el = cardRefs.current[id];
        if (!el) return null;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        let left = 0;
        let top = 0;
        while (el && el !== container) {
          left += el.offsetLeft;
          top += el.offsetTop;
          el = el.offsetParent;
        }
        return { left, right: left + w, top, bottom: top + h, cx: left + w / 2, cy: top + h / 2 };
      };

      const paths = [];

      // Står to personer rett ved siden av hverandre i samme gruppe?
      const neighbours = new Set();
      generations.flat().forEach((unit) => {
        for (let k = 0; k + 1 < unit.length; k++) {
          neighbours.add(`${unit[k].id}|${unit[k + 1].id}`);
          neighbours.add(`${unit[k + 1].id}|${unit[k].id}`);
        }
      });
      const areNeighbours = (a, b) => neighbours.has(`${a}|${b}`);

      // Strek mellom to som står ved siden av hverandre.
      // Partnere får farget strek, skilte får grå strek med to skråstreker over,
      // og to som bare har barn sammen får en tynn grå strek.
      const byId = new Map(persons.map((p) => [p.id, p]));
      const drawn = new Set();
      const connect = (idA, idB, partner) => {
        const key = [idA, idB].sort().join('|');
        if (drawn.has(key)) return;
        drawn.add(key);
        let a = box(idA);
        let b = box(idB);
        if (!a || !b) return;
        if (a.cx > b.cx) [a, b] = [b, a];
        if (areNeighbours(idA, idB)) {
          paths.push({ d: `M ${a.right} ${a.cy} L ${b.left} ${b.cy}`, partner });
          // Skråstrekene står litt til høyre, så de ikke treffer streken ned til barna
          if (partner === 'divorced') paths.push(slashes(a.right + (b.left - a.right) * 0.75, (a.cy + b.cy) / 2));
        } else {
          // Det står noen mellom dem (f.eks. ved tre partnere), så streken går i en bue over kortene
          const y = Math.min(a.top, b.top) - 14;
          paths.push({ d: `M ${a.cx} ${a.top} L ${a.cx} ${y} L ${b.cx} ${y} L ${b.cx} ${b.top}`, partner });
          if (partner === 'divorced') paths.push(slashes((a.cx + b.cx) / 2, y));
        }
      };
      persons.forEach((p) => {
        if (p.spouse_id) connect(p.id, p.spouse_id, p.partner_type || 'married');
      });
      persons.forEach((p) => p.ex_partner_ids?.forEach((exId) => connect(p.id, exId, 'divorced')));
      families.forEach((fam) => {
        const [a, b] = fam.parents;
        if (b && areNeighbours(a, b) && byId.get(a)?.spouse_id !== b) connect(a, b, 'coparent');
      });

      // Foreldre -> barn: en "gaffel" per familie
      families.forEach((fam, i) => {
        const parents = fam.parents.map(box).filter(Boolean);
        const kids = fam.children.map(box).filter(Boolean);
        if (!parents.length || !kids.length) return;

        const kidsTop = Math.min(...kids.map((k) => k.top));
        const parentsBottom = Math.max(...parents.map((p) => p.bottom));
        // Litt forskjellig høyde per familie så strekene ikke ligger oppå hverandre
        const midY = parentsBottom + (kidsTop - parentsBottom) * (0.3 + (i % 4) * 0.15);

        // Står foreldrene ved siden av hverandre (med en strek mellom seg)?
        const isCouple = fam.parents.length === 2 && areNeighbours(fam.parents[0], fam.parents[1]);

        let d = '';
        let xs = kids.map((k) => k.cx);
        if (isCouple) {
          // Streken starter midt på streken mellom foreldrene
          const startX = (parents[0].cx + parents[1].cx) / 2;
          d += `M ${startX} ${Math.max(parents[0].cy, parents[1].cy)} L ${startX} ${midY} `;
          xs.push(startX);
        } else {
          // Ellers går det en strek ned fra hver forelder
          parents.forEach((p) => { d += `M ${p.cx} ${p.bottom} L ${p.cx} ${midY} `; xs.push(p.cx); });
        }
        d += `M ${Math.min(...xs)} ${midY} L ${Math.max(...xs)} ${midY} `;
        kids.forEach((k) => { d += `M ${k.cx} ${midY} L ${k.cx} ${k.top} `; });
        paths.push({ d, color: FAMILY_COLORS[i % FAMILY_COLORS.length] });
      });

      setLines({ paths, size: { w: container.offsetWidth, h: container.offsetHeight } });
    };

    measure();
    window.addEventListener('resize', measure);
    // Bilder kan endre størrelsen litt når de lastes, så vi måler en gang til
    const t = setTimeout(measure, 300);
    return () => { window.removeEventListener('resize', measure); clearTimeout(t); };
  }, [generations, families, persons]);

  return (
    <ZoomPan>
      <div ref={containerRef} className="relative w-max px-8 py-10">
        <svg className="absolute inset-0 pointer-events-none" width={lines.size.w} height={lines.size.h}>
          {lines.paths.map((p, i) => (
            <path key={i} d={p.d} fill="none"
              {...(p.color ? { stroke: p.color, strokeOpacity: 0.75, strokeWidth: 2 } : PARTNER_LINES[p.partner] || PARTNER_LINES.married)} />
          ))}
        </svg>

        {/* Alle gruppene i en rad ligger i samme rute, og margen fra placeUnits skyver dem på plass */}
        <div className="relative flex flex-col gap-20">
          {generations.map((units, row) => (
            <div key={row} className="grid justify-items-start">
              {units.map((unit, i) => (
                <div key={unit[0].id} className="flex gap-10 w-max"
                  style={{ gridArea: '1 / 1', marginLeft: `${lefts[row][i]}rem` }}>
                  {unit.map((p) => (
                    <PersonCard key={p.id} person={p} onClick={() => onSelect(p.id)}
                      cardRef={(el) => { cardRefs.current[p.id] = el; }} />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ZoomPan>
  );
}

function PersonCard({ person, onClick, cardRef }) {
  return (
    <button ref={cardRef} onClick={onClick}
      className={`kort w-36 p-3 flex flex-col items-center text-center hover:shadow-lg hover:-translate-y-0.5 transition
        ${person.death_date ? 'grayscale-[40%]' : ''}`}>
      <Avatar person={person} size={64} />
      <div className="mt-2 font-bold text-sm leading-tight">{fullName(person)}</div>
      <div className="text-xs text-emerald-900/50 mt-0.5">
        {person.death_date && '✝ '}{lifeSpan(person)}
      </div>
    </button>
  );
}
