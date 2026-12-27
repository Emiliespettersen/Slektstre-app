import { Baby, Heart, Pencil, UserPlus, Users } from 'lucide-react';
import { age, childrenOf, exPartnersOf, formatDate, fullName, parentsOf, partnerLabel } from '../lib/people';
import Avatar from './Avatar';
import Modal from './Modal';

// Viser alt om én person, og hvem de er i slekt med.
export default function PersonDetails({ person, persons, onClose, onSelect, onEdit, onAddRelative }) {
  const parents = parentsOf(person, persons);
  const spouse = persons.find((p) => p.id === person.spouse_id);
  const exPartners = exPartnersOf(person, persons);
  const children = childrenOf(person, persons);
  const siblings = persons.filter((s) =>
    s.id !== person.id &&
    [s.parent1_id, s.parent2_id].some((id) => id && (id === person.parent1_id || id === person.parent2_id)));
  const years = age(person);

  return (
    <Modal title={fullName(person)} onClose={onClose}>
      <div className="flex flex-col items-center text-center mb-5">
        <Avatar person={person} size={120} />
        <div className="mt-3 text-sm text-emerald-900/70 space-y-0.5">
          {person.birth_date && <div>Born {formatDate(person.birth_date)}{person.birth_place && ` in ${person.birth_place}`}</div>}
          {!person.birth_date && person.birth_place && <div>Born in {person.birth_place}</div>}
          {person.death_date && <div>Died {formatDate(person.death_date)}</div>}
          {years !== null && <div>{person.death_date ? `Died aged ${years}` : `Age ${years}`}</div>}
        </div>
      </div>

      {person.notes && <p className="kort p-4 text-sm whitespace-pre-wrap mb-5">{person.notes}</p>}

      <Relatives title="Parents" people={parents} onSelect={onSelect} />
      <Relatives title={partnerLabel(person)} people={spouse ? [spouse] : []} onSelect={onSelect} />
      <Relatives title="Divorced from" people={exPartners} onSelect={onSelect} />
      <Relatives title="Children" people={children} onSelect={onSelect} />
      <Relatives title="Siblings" people={siblings} onSelect={onSelect} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-6">
        <SmallButton icon={UserPlus} disabled={parents.length >= 2}
          onClick={() => onAddRelative({ _parentOf: person })}>Parent</SmallButton>
        <SmallButton icon={Heart} disabled={!!spouse}
          onClick={() => onAddRelative({ spouse_id: person.id })}>Partner</SmallButton>
        <SmallButton icon={Baby}
          onClick={() => onAddRelative({ parent1_id: person.id, parent2_id: person.spouse_id || null, last_name: person.last_name })}>Child</SmallButton>
        <SmallButton icon={Users}
          onClick={() => onAddRelative({
            _siblingOf: person, parent1_id: person.parent1_id, parent2_id: person.parent2_id, last_name: person.last_name,
          })}>Sibling</SmallButton>
      </div>
      <button className="knapp-hoved mt-3 flex items-center justify-center gap-2" onClick={onEdit}>
        <Pencil size={18} /> Edit
      </button>
    </Modal>
  );
}

function Relatives({ title, people, onSelect }) {
  if (people.length === 0) return null;
  return (
    <div className="mb-4">
      <div className="etikett">{title}</div>
      <div className="flex flex-wrap gap-2">
        {people.map((p) => (
          <button key={p.id} onClick={() => onSelect(p.id)}
            className="kort pl-1 pr-3 py-1 flex items-center gap-2 text-sm font-medium hover:bg-white">
            <Avatar person={p} size={28} /> {fullName(p)}
          </button>
        ))}
      </div>
    </div>
  );
}

function SmallButton({ icon: Icon, children, ...props }) {
  return (
    <button {...props}
      className="py-3 rounded-xl bg-white/70 border border-emerald-900/10 text-sm font-semibold flex flex-col items-center gap-1 disabled:opacity-30">
      <Icon size={18} /> + {children}
    </button>
  );
}
