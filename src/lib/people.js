// Små hjelpefunksjoner for å vise personer og datoer.

export const fullName = (p) => [p.first_name, p.middle_name, p.last_name].filter(Boolean).join(' ');

export const initials = (p) =>
  [p.first_name, p.last_name].filter(Boolean).map((n) => n[0]).join('').toUpperCase();

// Datoer lagres som tekst i formatet ÅÅÅÅ-MM-DD, men vi godtar også bare
// år ('1976') eller måned og år ('1976-08') når man ikke vet hele datoen.

// Fra databasen til skjermen: "1976-08-29" -> "29.08.1976", "1976" -> "1976"
export const formatDate = (d) => (d ? d.split('-').reverse().join('.') : '');

// Fra skjemaet til databasen: "29.8.1976" -> "1976-08-29", "1976" -> "1976".
// Talltastaturet på iPhone har ikke punktum, så "29081976" og "081976" virker også.
// Gir null for tomt felt, og kaster en feil hvis datoen ikke gir mening.
export const parseDate = (text) => {
  const t = text.trim();
  if (!t) return null;
  const withDots = t.replace(/^(\d{2})(\d{2})(\d{4})$/, '$1.$2.$3').replace(/^(\d{2})(\d{4})$/, '$1.$2');
  const parts = withDots.split(/[.,\/\-\s]+/);
  if (parts.length > 3 || parts.some((x) => !/^\d+$/.test(x))) {
    throw new Error(`Could not understand the date "${t}". Try 29.08.1976, 29081976 or just 1976.`);
  }
  const [year, month, day] = parts.reverse().map(Number);
  if (year < 1 || year > 9999 || String(year).length !== 4) throw new Error(`The year in "${t}" must have four digits.`);
  if (month !== undefined && (month < 1 || month > 12)) throw new Error(`The month in "${t}" does not exist.`);
  if (day !== undefined && (day < 1 || day > new Date(year, month, 0).getDate())) throw new Error(`The day in "${t}" does not exist.`);
  const pad = (n) => String(n).padStart(2, '0');
  return [year, month && pad(month), day && pad(day)].filter(Boolean).join('-');
};

export const yearOf = (d) => (d ? d.slice(0, 4) : '');

// "1950 – 2010", "b. 1950" eller "" hvis vi ikke vet noe
export const lifeSpan = (p) => {
  const b = yearOf(p.birth_date);
  const d = yearOf(p.death_date);
  if (b && d) return `${b} – ${d}`;
  if (b) return `b. ${b}`;
  if (d) return `d. ${d}`;
  return '';
};

// Alder i dag, eller alder da personen døde.
// Hvis vi bare vet årstallet, blir det omtrentlig (kan bomme med ett år).
export const age = (p) => {
  if (!p.birth_date) return null;
  const toDate = (d) => {
    const [y, m = 1, day = 1] = d.split('-').map(Number);
    return new Date(y, m - 1, day);
  };
  const birth = toDate(p.birth_date);
  const end = p.death_date ? toDate(p.death_date) : new Date();
  let a = end.getFullYear() - birth.getFullYear();
  const hadBirthday =
    end.getMonth() > birth.getMonth() ||
    (end.getMonth() === birth.getMonth() && end.getDate() >= birth.getDate());
  if (!hadBirthday) a--;
  return a;
};

// Typer forhold mellom to partnere. `label` brukes i skjemaet,
// `with` i detaljvinduet ("Living with Ola").
// "Divorced" lagres ikke som partner_type, men i ex_partner_ids. Da er partnerfeltet ledig for en ny partner.
export const PARTNER_TYPES = {
  married: { label: 'Married', with: 'Married to' },
  cohabitant: { label: 'Living together', with: 'Living with' },
  dating: { label: 'Dating', with: 'Dating' },
  divorced: { label: 'Divorced', with: 'Divorced from' },
};

export const partnerLabel = (p) => (PARTNER_TYPES[p.partner_type] || PARTNER_TYPES.married).with;

// Alle personen er skilt fra. Skilsmissen kan være lagret hos bare den ene av de to,
// så vi sjekker begge veier.
export const exPartnersOf = (person, persons) =>
  persons.filter((p) =>
    p.id !== person.id &&
    (person.ex_partner_ids?.includes(p.id) || p.ex_partner_ids?.includes(person.id)));

export const childrenOf = (person, persons) =>
  persons.filter((c) => c.parent1_id === person.id || c.parent2_id === person.id);

export const parentsOf = (person, persons) =>
  persons.filter((p) => p.id === person.parent1_id || p.id === person.parent2_id);

export const genderColor = (g) =>
  g === 'female' ? '#f3c4b5' : g === 'male' ? '#b9d3e6' : '#d9d5c3';
