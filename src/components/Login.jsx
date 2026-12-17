import { useState } from 'react';
import { signIn, signUp } from '../lib/db';

export default function Login() {
  const [mode, setMode] = useState('login'); // 'login' eller 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const hasCode = new URLSearchParams(window.location.search).get('kode');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        const data = await signUp(email, password);
        // Hvis Supabase krever e-postbekreftelse, får vi ingen session ennå
        if (!data.session) setInfo('Sjekk e-posten din og trykk på lenken for å bekrefte kontoen.');
      }
    } catch (err) {
      setError(translateError(err.message));
    }
    setBusy(false);
  };

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col px-6 py-12 slide-up">
      <div className="flex-1 flex flex-col justify-center items-center text-center">
        <div className="text-6xl mb-3">🌳</div>
        <h1 className="display-font text-5xl leading-none">Emilies</h1>
        <h2 className="display-font text-3xl mb-3 text-emerald-800">Slektstre</h2>
        <p className="text-emerald-900/60 text-sm max-w-xs">
          {hasCode
            ? 'Du er invitert til et slektstre! Logg inn eller lag en konto for å bli med.'
            : 'Samle hele familien på ett sted, og la de andre bidra.'}
        </p>
      </div>

      <form onSubmit={submit} className="kort p-5 space-y-3">
        <div className="grid grid-cols-2 gap-1 p-1 bg-emerald-900/5 rounded-xl">
          <Tab active={mode === 'login'} onClick={() => setMode('login')}>Logg inn</Tab>
          <Tab active={mode === 'signup'} onClick={() => setMode('signup')}>Ny konto</Tab>
        </div>
        <input className="felt" type="email" placeholder="E-post" value={email}
          onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <input className="felt" type="password" placeholder="Passord (minst 6 tegn)" value={password}
          onChange={(e) => setPassword(e.target.value)} required minLength={6}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        {error && <p className="text-red-700 text-sm">{error}</p>}
        {info && <p className="text-emerald-800 text-sm">{info}</p>}
        <button className="knapp-hoved" disabled={busy}>
          {busy ? 'Vent litt...' : mode === 'login' ? 'Logg inn' : 'Lag konto'}
        </button>
      </form>
    </div>
  );
}

function Tab({ active, onClick, children }) {
  return (
    <button type="button" onClick={onClick}
      className={`py-2 rounded-lg text-sm font-semibold transition ${active ? 'bg-white shadow' : 'text-emerald-900/60'}`}>
      {children}
    </button>
  );
}

// Supabase gir feilmeldinger på engelsk, så vi oversetter de vanligste
function translateError(msg) {
  if (msg.includes('Invalid login credentials')) return 'Feil e-post eller passord.';
  if (msg.includes('already registered')) return 'Det finnes allerede en konto med den e-posten.';
  if (msg.includes('Email not confirmed')) return 'Du må bekrefte e-posten din først.';
  return msg;
}
