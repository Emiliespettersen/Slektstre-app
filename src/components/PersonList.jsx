import { useState } from 'react';
import { Search } from 'lucide-react';
import { fullName, lifeSpan } from '../lib/people';
import Avatar from './Avatar';

// Enkel liste over alle personene, med søk.
export default function PersonList({ persons, onSelect }) {
  const [query, setQuery] = useState('');

  const shown = persons
    .filter((p) => fullName(p).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => fullName(a).localeCompare(fullName(b), 'nb'));

  return (
    <div className="max-w-xl mx-auto p-4 pb-24">
      <div className="relative mb-4">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-900/40" />
        <input className="felt pl-10" placeholder="Search by name" value={query}
          onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p className="text-xs text-emerald-900/50 mb-2">{shown.length} {shown.length === 1 ? 'person' : 'people'}</p>
      <div className="space-y-2">
        {shown.map((p) => (
          <button key={p.id} onClick={() => onSelect(p.id)}
            className="kort w-full p-3 flex items-center gap-3 text-left hover:bg-white transition">
            <Avatar person={p} size={44} />
            <div>
              <div className="font-semibold">{fullName(p)}</div>
              <div className="text-xs text-emerald-900/50">{lifeSpan(p)}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
