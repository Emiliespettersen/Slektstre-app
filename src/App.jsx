import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getMyTrees } from './lib/db';
import Login from './components/Login';
import TreePicker from './components/TreePicker';
import TreePage from './components/TreePage';

// App bestemmer hvilken skjerm som vises:
//   ikke logget inn  -> Login
//   ikke valgt tre   -> TreePicker
//   ellers           -> TreePage
export default function App() {
  const [session, setSession] = useState(undefined); // undefined = laster fortsatt
  const [tree, setTree] = useState(null);

  // Følg med på om brukeren logger inn eller ut
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Husk sist åpnede tre, så du havner rett i det neste gang
  useEffect(() => {
    if (!session) return;
    const lastId = localStorage.getItem('lastTreeId');
    if (lastId && !new URLSearchParams(window.location.search).get('kode')) {
      getMyTrees()
        .then((trees) => setTree(trees.find((t) => t.id === lastId) || null))
        .catch(() => {});
    }
  }, [session]);

  const openTree = (t) => {
    setTree(t);
    if (t) localStorage.setItem('lastTreeId', t.id);
    else localStorage.removeItem('lastTreeId');
  };

  return (
    <div
      className="body-font min-h-screen w-full text-emerald-950"
      style={{ background: 'linear-gradient(160deg, #fdf6e3 0%, #e7efd9 55%, #c9dfc0 100%)' }}
    >
      {session === undefined && (
        <div className="min-h-screen flex items-center justify-center text-emerald-900/50">Loading...</div>
      )}
      {session === null && <Login />}
      {session && !tree && <TreePicker user={session.user} onOpen={openTree} />}
      {session && tree && (
        <TreePage user={session.user} tree={tree} onBack={() => openTree(null)} onTreeChange={setTree} />
      )}
    </div>
  );
}
