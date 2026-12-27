import { useEffect, useState } from 'react';
import { LogOut, Plus, Users, ChevronRight } from 'lucide-react';
import { createTree, getMyTrees, joinTree, signOut } from '../lib/db';

// Skjermen der du velger tre, lager et nytt eller blir med med en kode.
export default function TreePicker({ user, onOpen }) {
  const codeFromUrl = new URLSearchParams(window.location.search).get('kode') || '';

  const [trees, setTrees] = useState(null);
  const [newName, setNewName] = useState('');
  const [code, setCode] = useState(codeFromUrl);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getMyTrees().then(setTrees).catch((e) => setError(e.message));
  }, []);

  const run = async (action) => {
    setError('');
    setBusy(true);
    try {
      const tree = await action();
      // Fjern ?kode= fra adressen så den ikke blir brukt igjen
      window.history.replaceState({}, '', window.location.pathname);
      onOpen(tree);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  return (
    <div className="max-w-md mx-auto min-h-screen px-6 py-10 slide-up">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="display-font text-3xl">Your family trees</h1>
          <p className="text-sm text-emerald-900/50">{user.email}</p>
        </div>
        <button onClick={signOut} className="p-3 rounded-xl hover:bg-emerald-900/10" title="Log out">
          <LogOut size={20} />
        </button>
      </div>

      {trees === null && <p className="text-emerald-900/50">Loading...</p>}
      {trees?.length === 0 && (
        <p className="text-emerald-900/60 mb-6">You don't have any trees yet. Create a new one or join one with a code.</p>
      )}
      <div className="space-y-2 mb-8">
        {trees?.map((t) => (
          <button key={t.id} onClick={() => onOpen(t)}
            className="kort w-full p-4 flex items-center gap-3 text-left hover:bg-white transition active:scale-[0.98]">
            <span className="text-3xl">🌳</span>
            <span className="flex-1">
              <span className="block font-bold">{t.name}</span>
              <span className="block text-xs text-emerald-900/50">
                {t.owner_id === user.id ? 'Your tree' : 'Shared with you'} · code {t.share_code}
              </span>
            </span>
            <ChevronRight size={20} className="text-emerald-900/40" />
          </button>
        ))}
      </div>

      <div className="kort p-5 mb-4">
        <label className="etikett">Create a new tree</label>
        <div className="flex gap-2">
          <input className="felt" placeholder="E.g. The Pettersen family" value={newName}
            onChange={(e) => setNewName(e.target.value)} />
          <button disabled={busy || !newName.trim()} onClick={() => run(() => createTree(newName.trim()))}
            className="px-4 rounded-xl bg-emerald-900 text-amber-50 disabled:opacity-40">
            <Plus size={20} />
          </button>
        </div>
      </div>

      <div className="kort p-5">
        <label className="etikett">Join a tree with a code</label>
        <div className="flex gap-2">
          <input className="felt uppercase tracking-widest font-mono" placeholder="ABC123" value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} />
          <button disabled={busy || code.trim().length < 4} onClick={() => run(() => joinTree(code))}
            className="px-4 rounded-xl bg-emerald-900 text-amber-50 disabled:opacity-40">
            <Users size={20} />
          </button>
        </div>
      </div>

      {error && <p className="text-red-700 text-sm mt-4">{error}</p>}
    </div>
  );
}
