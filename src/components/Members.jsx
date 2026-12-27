import { useEffect, useState } from 'react';
import { Crown, LogOut } from 'lucide-react';
import { getMembers, leaveTree, renameTree } from '../lib/db';

// Hvem som er med og kan bidra til treet, og innstillinger for treet.
export default function Members({ user, tree, onTreeChange, onLeft }) {
  const [members, setMembers] = useState([]);
  const [name, setName] = useState(tree.name);
  const isOwner = tree.owner_id === user.id;

  const load = () => getMembers(tree.id).then(setMembers);
  useEffect(() => { load(); }, [tree.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveName = async () => {
    await renameTree(tree.id, name);
    onTreeChange({ ...tree, name });
  };

  const remove = async (m) => {
    const self = m.user_id === user.id;
    if (!confirm(self ? 'Do you want to leave this tree?' : `Remove ${m.email} from the tree?`)) return;
    await leaveTree(tree.id, m.user_id);
    if (self) onLeft();
    else load();
  };

  return (
    <div className="max-w-xl mx-auto p-4 space-y-6">
      <div className="kort p-5 text-center">
        <p className="text-sm text-emerald-900/60 mb-2">Share this code with your family so they can add people to the tree:</p>
        <div className="font-mono text-4xl tracking-[0.3em] font-bold">{tree.share_code}</div>
      </div>

      <div>
        <div className="etikett">Contributors ({members.length})</div>
        <div className="space-y-2">
          {members.map((m) => (
            <div key={m.user_id} className="kort p-3 flex items-center gap-3">
              <div className="flex-1 truncate">
                {m.email || 'Unknown'} {m.user_id === user.id && <span className="text-xs text-emerald-900/50">(you)</span>}
              </div>
              {m.role === 'owner'
                ? <Crown size={18} className="text-amber-600" />
                : (isOwner || m.user_id === user.id) && (
                  <button onClick={() => remove(m)} className="text-red-700 p-1" title="Remove">
                    <LogOut size={18} />
                  </button>
                )}
            </div>
          ))}
        </div>
      </div>

      {isOwner && (
        <div className="kort p-5">
          <label className="etikett">Tree name</label>
          <div className="flex gap-2">
            <input className="felt" value={name} onChange={(e) => setName(e.target.value)} />
            <button onClick={saveName} disabled={!name.trim() || name === tree.name}
              className="px-4 rounded-xl bg-emerald-900 text-amber-50 font-semibold disabled:opacity-40">Save</button>
          </div>
        </div>
      )}
    </div>
  );
}
