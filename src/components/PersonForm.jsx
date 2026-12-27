import { useState } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import { addParentTo, deletePerson, savePerson, setMissingParents } from '../lib/db';
import { resizeImage } from '../lib/images';
import { PARTNER_TYPES, exPartnersOf, formatDate, fullName, parseDate } from '../lib/people';
import Avatar from './Avatar';
import Modal from './Modal';

// Spesialverdi i nedtrekkslistene som betyr "lag en ny person her"
const NEW = '__new__';

// Feltene en person har. Brukes for å lage et tomt skjema.
const EMPTY = {
  first_name: '', middle_name: '', last_name: '', gender: '', birth_date: '', death_date: '',
  birth_place: '', notes: '', photo: null, parent1_id: '', parent2_id: '', spouse_id: '', partner_type: 'married',
};

// Skjema for å legge til eller endre en person.
// `person` kan være en eksisterende person, eller et utkast som { parent1_id: ... }
// når du trykker "+ Child" osv. `_parentOf` betyr "denne nye personen er forelder til ...",
// og `_siblingOf` betyr "denne nye personen er søsken til ...".
export default function PersonForm({ tree, person, persons, onClose, onSaved }) {
  const { _parentOf, _siblingOf, ...start } = person;
  const isNew = !person.id;
  // Søsken finner vi via felles foreldre. Mangler de, må de fylles ut i skjemaet.
  const siblingNeedsParents = _siblingOf && !_siblingOf.parent1_id && !_siblingOf.parent2_id;

  // Database-verdier kan være null, men input-felt vil ha tom tekst
  const [form, setForm] = useState(() => {
    const f = { ...EMPTY };
    for (const key of Object.keys(EMPTY)) f[key] = start[key] ?? EMPTY[key];
    // Datoene vises som DD.MM.ÅÅÅÅ i skjemaet
    f.birth_date = formatDate(f.birth_date);
    f.death_date = formatDate(f.death_date);
    return f;
  });
  // Navn på nye personer som skal lages fra nedtrekkslistene,
  // f.eks. { spouse_id: { first_name: 'Ola', last_name: 'Nordmann' } }
  const [newPeople, setNewPeople] = useState({});
  // Id-ene til de personen er skilt fra, og om det skal lages en ny person der ("" eller NEW)
  const [startExIds] = useState(() => exPartnersOf(person, persons).map((p) => p.id));
  const [exIds, setExIds] = useState(startExIds);
  const [newEx, setNewEx] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // For Parent 1, Parent 2 og Partner: husk også navnet hvis "+ New person" er valgt
  const selectPerson = (key) => (e) => {
    const value = e.target.value;
    setForm({ ...form, [key]: value });
    if (value === NEW && !newPeople[key]) {
      setNewPeople({ ...newPeople, [key]: { first_name: '', middle_name: '', last_name: '' } });
    }
  };
  // For "Divorced from": en som finnes, legges rett i lista. "+ New person" viser navnefeltene.
  const selectEx = (e) => {
    const value = e.target.value;
    if (value && value !== NEW) setExIds([...exIds, value]);
    setNewEx(value === NEW ? NEW : '');
  };
  const newPersonProps = (key, value = form[key]) => ({
    isNew: value === NEW,
    newPerson: newPeople[key] || {},
    onNewPersonChange: (field, value) =>
      setNewPeople({ ...newPeople, [key]: { ...newPeople[key], [field]: value } }),
  });

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const photo = await resizeImage(file);
      setForm((f) => ({ ...f, photo }));
    } catch {
      setError('Could not read the photo. Try a different one (JPG or PNG).');
    }
  };

  // Hvem kan velges som forelder? Ikke deg selv, og ikke dine egne etterkommere.
  // Søsken har samme foreldre, så for et nytt søsken gjelder det samme for personen du startet hos.
  const descendants = descendantIds(person.id || _siblingOf?.id, persons);
  if (_siblingOf) descendants.add(_siblingOf.id);
  const others = persons
    .filter((p) => p.id !== person.id)
    .sort((a, b) => fullName(a).localeCompare(fullName(b), 'nb'));
  const parentOptions = others.filter((p) => !descendants.has(p.id));
  const exOptions = others.filter((p) => !exIds.includes(p.id) && p.id !== form.spouse_id);

  const save = async (e) => {
    e.preventDefault();
    if (_siblingOf) {
      const chosen = [form.parent1_id, form.parent2_id].filter(Boolean);
      const shared = chosen.some((id) => id === _siblingOf.parent1_id || id === _siblingOf.parent2_id);
      if (siblingNeedsParents ? chosen.length === 0 : !shared) {
        setError(siblingNeedsParents
          ? 'Choose or add at least one parent, so we know they are siblings.'
          : `Siblings must share at least one parent with ${_siblingOf.first_name}.`);
        return;
      }
    }
    setBusy(true);
    setError('');
    try {
      // Gjør tomme felt om til null før vi lagrer
      const data = { tree_id: tree.id };
      for (const [key, value] of Object.entries(form)) data[key] = value === '' ? null : value;
      data.birth_date = parseDate(form.birth_date);
      data.death_date = parseDate(form.death_date);
      if (!isNew) data.id = person.id;

      // Lag først de nye personene som er valgt med "+ New person", og bruk id-en deres
      const choices = { parent1_id: form.parent1_id, parent2_id: form.parent2_id, spouse_id: form.spouse_id, ex: newEx };
      const createdIds = {};
      for (const [key, value] of Object.entries(choices)) {
        if (value !== NEW) continue;
        const np = newPeople[key] || {};
        if (!np.first_name?.trim()) throw new Error('Enter a first name for the new person.');
        const created = await savePerson(
          {
            tree_id: tree.id,
            first_name: np.first_name.trim(),
            middle_name: np.middle_name?.trim() || null,
            last_name: np.last_name?.trim() || null,
          },
          persons,
        );
        createdIds[key] = created.id;
      }
      const { ex: createdExId, ...createdRelatives } = createdIds;
      Object.assign(data, createdRelatives);

      // Partneren er enten nåværende (spouse_id) eller en de er skilt fra (ex_partner_ids), aldri begge deler
      let newExIds = createdExId ? [...exIds, createdExId] : exIds;
      newExIds = newExIds.filter((id) => id !== data.spouse_id);
      if (data.spouse_id && form.partner_type === 'divorced') {
        newExIds = [...newExIds, data.spouse_id];
        data.spouse_id = null;
      }
      if ([...newExIds].sort().join() !== [...startExIds].sort().join()) data.ex_partner_ids = newExIds;

      // Uten partner sender vi ikke forholdstype i det hele tatt
      if (data.spouse_id) data.partner_type = form.partner_type || 'married';
      else delete data.partner_type;

      if (siblingNeedsParents) await setMissingParents(_siblingOf, data);
      const saved = await savePerson(data, persons);
      if (_parentOf) await addParentTo(_parentOf, saved.id);
      onSaved(saved);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm(`Delete ${fullName(person)}? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await deletePerson(person.id);
      onSaved(null);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const title = isNew
    ? _parentOf ? `Parent of ${_parentOf.first_name}`
      : _siblingOf ? `Sibling of ${_siblingOf.first_name}` : 'New person'
    : `Edit ${person.first_name}`;

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        {/* Bilde */}
        <label className="flex flex-col items-center cursor-pointer">
          <div className="relative">
            <Avatar person={{ ...form, first_name: form.first_name || '?' }} size={110} />
            <span className="absolute bottom-0 right-0 bg-emerald-900 text-amber-50 rounded-full p-2 shadow">
              <Camera size={18} />
            </span>
          </div>
          <input type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
          {form.photo && (
            <button type="button" className="text-xs text-red-700 mt-2"
              onClick={(e) => { e.preventDefault(); setForm({ ...form, photo: null }); }}>
              Remove photo
            </button>
          )}
        </label>

        <div className="grid grid-cols-2 gap-3">
          <Field label="First name *"><input className="felt" value={form.first_name} onChange={set('first_name')} required /></Field>
          <Field label="Middle / maiden name"><input className="felt" value={form.middle_name} onChange={set('middle_name')} /></Field>
          <div className="col-span-2">
            <Field label="Last name"><input className="felt" value={form.last_name} onChange={set('last_name')} /></Field>
          </div>
          {/* Vanlige tekstfelt, så man kan skrive bare årstall hvis man ikke vet hele datoen */}
          <Field label="Born"><input className="felt" inputMode="numeric" placeholder="DD.MM.YYYY or YYYY"
            value={form.birth_date} onChange={set('birth_date')} /></Field>
          <Field label="Died"><input className="felt" inputMode="numeric" placeholder="DD.MM.YYYY or YYYY"
            value={form.death_date} onChange={set('death_date')} /></Field>
          <p className="col-span-2 -mt-1 text-xs text-emerald-900/50">Dates can be typed without dots, day first: 29081976</p>
          <Field label="Place of birth"><input className="felt" value={form.birth_place} onChange={set('birth_place')} /></Field>
          <Field label="Gender">
            <select className="felt" value={form.gender} onChange={set('gender')}>
              <option value="">Not selected</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <PersonSelect label="Parent 1" value={form.parent1_id} onChange={selectPerson('parent1_id')}
            options={parentOptions.filter((p) => p.id !== form.parent2_id)} {...newPersonProps('parent1_id')} />
          <PersonSelect label="Parent 2" value={form.parent2_id} onChange={selectPerson('parent2_id')}
            options={parentOptions.filter((p) => p.id !== form.parent1_id)} {...newPersonProps('parent2_id')} />
          {siblingNeedsParents && (
            <p className="col-span-2 -mt-1 text-xs text-emerald-900/50">
              Siblings are linked through their parents. Fill in at least one, and they will be added to {_siblingOf.first_name} too.
              If you don't know the name, choose “+ New person” and type “Unknown”.
            </p>
          )}
        </div>
        {/* "Relationship" vises bare når en partner er valgt */}
        <div className="grid grid-cols-3 gap-3">
          <div className={form.spouse_id ? 'col-span-2' : 'col-span-3'}>
            <PersonSelect label="Partner" value={form.spouse_id} onChange={selectPerson('spouse_id')} options={others}
              {...newPersonProps('spouse_id')} />
          </div>
          {form.spouse_id && (
            <Field label="Relationship">
              <select className="felt" value={form.partner_type || 'married'} onChange={set('partner_type')}>
                {Object.entries(PARTNER_TYPES).map(([value, t]) => <option key={value} value={value}>{t.label}</option>)}
              </select>
            </Field>
          )}
          {form.spouse_id && form.partner_type === 'divorced' && (
            <p className="col-span-3 -mt-1 text-xs text-emerald-900/50">
              When you save, the partner moves to “Divorced from”, and you can add a new partner later.
            </p>
          )}
        </div>

        {/* Tidligere ektefeller. Kan være flere, og kommer i tillegg til partneren over. */}
        <div>
          <PersonSelect label="Divorced from" emptyLabel={exIds.length ? 'Add more...' : 'None'}
            value={newEx} onChange={selectEx} options={exOptions} {...newPersonProps('ex', newEx)} />
          {exIds.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {persons.filter((p) => exIds.includes(p.id)).map((p) => (
                <span key={p.id} className="kort pl-3 pr-1 py-1 flex items-center gap-1 text-sm font-medium">
                  {fullName(p)}
                  <button type="button" title={`Remove ${fullName(p)} from “Divorced from”`} className="p-1.5 text-red-700"
                    onClick={() => setExIds(exIds.filter((id) => id !== p.id))}>
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <Field label="Notes / history">
          <textarea className="felt min-h-24" value={form.notes} onChange={set('notes')}
            placeholder="Occupation, where they lived, funny stories..." />
        </Field>

        {error && <p className="text-red-700 text-sm">{error}</p>}

        <button className="knapp-hoved" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
        {!isNew && (
          <button type="button" onClick={remove} disabled={busy}
            className="w-full py-3 text-red-700 font-semibold flex items-center justify-center gap-2">
            <Trash2 size={18} /> Delete person
          </button>
        )}
      </form>
    </Modal>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="etikett">{label}</span>
      {children}
    </label>
  );
}

// Nedtrekksliste for å velge en person. Velger man "+ New person",
// dukker det opp felt for fornavn, mellomnavn og etternavn rett under.
function PersonSelect({ label, emptyLabel = 'None', value, onChange, options, isNew, newPerson, onNewPersonChange }) {
  return (
    <div>
      <Field label={label}>
        <select className="felt" value={value} onChange={onChange}>
          <option value="">{emptyLabel}</option>
          <option value={NEW}>+ New person...</option>
          {options.map((p) => <option key={p.id} value={p.id}>{fullName(p)}</option>)}
        </select>
      </Field>
      {isNew && (
        <div className="mt-2 p-2 rounded-xl bg-emerald-900/5 space-y-2">
          <input className="felt" placeholder="First name *" autoFocus value={newPerson.first_name || ''}
            onChange={(e) => onNewPersonChange('first_name', e.target.value)} />
          <input className="felt" placeholder="Middle / maiden name" value={newPerson.middle_name || ''}
            onChange={(e) => onNewPersonChange('middle_name', e.target.value)} />
          <input className="felt" placeholder="Last name" value={newPerson.last_name || ''}
            onChange={(e) => onNewPersonChange('last_name', e.target.value)} />
        </div>
      )}
    </div>
  );
}

// Finner barn, barnebarn osv. til en person (så vi ikke lager "løkker" i treet)
function descendantIds(id, persons) {
  const result = new Set();
  if (!id) return result;
  const stack = [id];
  while (stack.length) {
    const current = stack.pop();
    for (const p of persons) {
      if ((p.parent1_id === current || p.parent2_id === current) && !result.has(p.id)) {
        result.add(p.id);
        stack.push(p.id);
      }
    }
  }
  return result;
}
