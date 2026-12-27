import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, List, Network, Plus, Share2, Users } from 'lucide-react';
import { getPersons, subscribeToTree } from '../lib/db';
import FamilyTree from './FamilyTree';
import PersonList from './PersonList';
import PersonDetails from './PersonDetails';
import PersonForm from './PersonForm';
import Members from './Members';

// Hovedskjermen for ett tre.
export default function TreePage({ user, tree, onBack, onTreeChange }) {
  const [persons, setPersons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('tree'); // 'tree', 'list' eller 'members'
  const [selectedId, setSelectedId] = useState(null); // personen som vises i detalj
  const [editing, setEditing] = useState(null); // personen som redigeres ({} = ny)
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState('');
  const latestLoad = useRef(0); // nummeret på den siste hentingen

  const reload = useCallback(async () => {
    // Flere hentinger kan gå samtidig. Bare den siste får oppdatere skjermen,
    // så et tregt, gammelt svar ikke overskriver et nytt.
    const load = ++latestLoad.current;
    try {
      const data = await getPersons(tree.id);
      if (load !== latestLoad.current) return;
      setPersons(data);
      setLoadError('');
    } catch (e) {
      if (load !== latestLoad.current) return;
      setLoadError(e.message);
    }
    setLoading(false);
  }, [tree.id]);

  // Hent personer, og hent på nytt hver gang noen endrer noe
  useEffect(() => {
    reload();
    return subscribeToTree(tree.id, reload);
  }, [tree.id, reload]);

  // Hent også på nytt når du kommer tilbake til fanen eller får nett igjen
  useEffect(() => {
    const reloadIfVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', reloadIfVisible);
    window.addEventListener('focus', reloadIfVisible);
    window.addEventListener('online', reloadIfVisible);
    return () => {
      document.removeEventListener('visibilitychange', reloadIfVisible);
      window.removeEventListener('focus', reloadIfVisible);
      window.removeEventListener('online', reloadIfVisible);
    };
  }, [reload]);

  const shareLink = `${window.location.origin}${window.location.pathname}?kode=${tree.share_code}`;

  const copyCode = async () => {
    await navigator.clipboard.writeText(tree.share_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const share = async () => {
    const text = `Join the family tree "${tree.name}"! Use the code ${tree.share_code}`;
    if (navigator.share) {
      navigator.share({ title: tree.name, text, url: shareLink }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(`${text}: ${shareLink}`);
      alert('Link copied!');
    }
  };

  const selected = persons.find((p) => p.id === selectedId);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Toppen */}
      <header className="sticky top-0 z-20 bg-[#fdf6e3]/90 backdrop-blur border-b border-emerald-900/10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={onBack} className="p-2 rounded-xl hover:bg-emerald-900/10" title="All trees">
            <ArrowLeft size={20} />
          </button>
          <h1 className="display-font text-2xl flex-1 truncate">{tree.name}</h1>
          <button onClick={copyCode} title="Copy the code"
            className="px-3 py-2 rounded-xl bg-white/70 border border-emerald-900/10 font-mono text-sm flex items-center gap-2">
            {tree.share_code} {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
          <button onClick={share} className="p-2 rounded-xl hover:bg-emerald-900/10" title="Share the tree">
            <Share2 size={20} />
          </button>
        </div>
        <nav className="max-w-6xl mx-auto px-4 pb-2 flex gap-1">
          <ViewTab icon={Network} active={view === 'tree'} onClick={() => setView('tree')}>Tree</ViewTab>
          <ViewTab icon={List} active={view === 'list'} onClick={() => setView('list')}>List</ViewTab>
          <ViewTab icon={Users} active={view === 'members'} onClick={() => setView('members')}>Contributors</ViewTab>
        </nav>
      </header>

      {/* Innholdet */}
      <main className="flex-1">
        {loading && <p className="p-8 text-center text-emerald-900/50">Loading...</p>}
        {loadError && (
          <p className="p-4 text-center text-sm text-red-700">
            Could not load the tree: {loadError}{' '}
            <button onClick={reload} className="underline font-semibold">Try again</button>
          </p>
        )}
        {!loading && !loadError && persons.length === 0 && view !== 'members' && (
          <div className="max-w-md mx-auto text-center p-10 slide-up">
            <div className="text-5xl mb-3">🌱</div>
            <p className="mb-6 text-emerald-900/70">The tree is empty. Start with yourself and build from there!</p>
            <button className="knapp-hoved" onClick={() => setEditing({})}>Add the first person</button>
          </div>
        )}
        {!loading && persons.length > 0 && view === 'tree' && (
          <FamilyTree persons={persons} onSelect={setSelectedId} />
        )}
        {!loading && persons.length > 0 && view === 'list' && (
          <PersonList persons={persons} onSelect={setSelectedId} />
        )}
        {view === 'members' && (
          <Members user={user} tree={tree} onTreeChange={onTreeChange} onLeft={onBack} />
        )}
      </main>

      {/* Pluss-knappen nede i hjørnet */}
      {persons.length > 0 && view !== 'members' && (
        <button onClick={() => setEditing({})} title="Add person"
          className="fixed bottom-6 right-6 z-20 w-14 h-14 rounded-full bg-emerald-900 text-amber-50 shadow-xl flex items-center justify-center active:scale-90 transition">
          <Plus size={28} />
        </button>
      )}

      {selected && !editing && (
        <PersonDetails
          person={selected}
          persons={persons}
          onClose={() => setSelectedId(null)}
          onSelect={setSelectedId}
          onEdit={() => setEditing(selected)}
          onAddRelative={(draft) => setEditing(draft)}
        />
      )}
      {editing && (
        <PersonForm
          tree={tree}
          person={editing}
          persons={persons}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            // Kom du fra "+ Parent", "+ Partner", "+ Child" eller "+ Sibling", går du tilbake til personen
            // du startet hos. Ellers blir neste "+ Parent" fort lagt på feil person.
            const cameFrom = !editing.id && (editing._parentOf?.id || editing._siblingOf?.id || editing.spouse_id || editing.parent1_id);
            setEditing(null);
            setSelectedId(cameFrom || saved?.id || null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function ViewTab({ icon: Icon, active, onClick, children }) {
  return (
    <button onClick={onClick}
      className={`px-3 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition
        ${active ? 'bg-emerald-900 text-amber-50' : 'text-emerald-900/70 hover:bg-emerald-900/10'}`}>
      <Icon size={16} /> {children}
    </button>
  );
}
