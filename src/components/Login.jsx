import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { signIn, signUp } from '../lib/db';

export default function Login() {
  const [mode, setMode] = useState('login'); // 'login' eller 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [confirmEmail, setConfirmEmail] = useState(''); // adressen som må bekreftes, eller '' hvis ingen
  const [busy, setBusy] = useState(false);

  const hasCode = new URLSearchParams(window.location.search).get('kode');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        const data = await signUp(email, password);
        // Finnes kontoen fra før, svarer Supabase med en bruker uten "identities" og sender ingen e-post
        if (data.user?.identities?.length === 0) throw new Error('User already registered');
        // Hvis Supabase krever e-postbekreftelse, får vi ingen session ennå
        if (!data.session) setConfirmEmail(email);
      }
    } catch (err) {
      if (err.message.includes('Email not confirmed')) setConfirmEmail(email);
      else setError(friendlyLoginError(err.message));
    }
    setBusy(false);
  };

  // Tilbake til innloggingen når e-posten er bekreftet
  const backToLogin = () => {
    setConfirmEmail('');
    setMode('login');
  };

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col px-6 py-12 slide-up">
      <div className="flex-1 flex flex-col justify-center items-center text-center">
        <div className="text-6xl mb-3">🌳</div>
        <h1 className="display-font text-5xl leading-none">Emilie's</h1>
        <h2 className="display-font text-3xl mb-3 text-emerald-800">Family Tree</h2>
        <p className="text-emerald-900/60 text-sm max-w-xs">
          {hasCode
            ? "You've been invited to a family tree! Log in or create an account to join."
            : 'Gather the whole family in one place, and let everyone contribute.'}
        </p>
      </div>

      {confirmEmail ? (
        <ConfirmEmail email={confirmEmail} hasCode={hasCode} onBack={backToLogin} />
      ) : (
        <form onSubmit={submit} className="kort p-5 space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 bg-emerald-900/5 rounded-xl">
            <Tab active={mode === 'login'} onClick={() => setMode('login')}>Log in</Tab>
            <Tab active={mode === 'signup'} onClick={() => setMode('signup')}>New account</Tab>
          </div>
          <input className="felt" type="email" placeholder="Email" value={email}
            onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <input className="felt" type="password" placeholder="Password (at least 6 characters)" value={password}
            onChange={(e) => setPassword(e.target.value)} required minLength={6}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          {error && <p className="text-red-700 text-sm">{error}</p>}
          <button className="knapp-hoved" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>
      )}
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

// Vises i stedet for skjemaet når kontoen må bekreftes med e-post før man kan logge inn.
function ConfirmEmail({ email, hasCode, onBack }) {
  return (
    <div className="kort p-6 text-center space-y-3" role="status">
      <MailCheck size={48} className="mx-auto text-emerald-800" />
      <h3 className="display-font text-2xl">Confirm your email</h3>
      <p>
        You need to confirm your email before you can log in. We sent a link to{' '}
        <strong className="break-all">{email}</strong>.
      </p>
      <p className="text-sm text-emerald-900/70">
        Open the email and click the link. Can't find it? Check your spam folder.
        {hasCode && ' Afterwards, open the invitation link again to join the tree.'}
      </p>
      <button type="button" className="knapp-hoved" onClick={onBack}>I've confirmed, log in</button>
    </div>
  );
}

// Gjør de vanligste feilmeldingene fra Supabase lettere å forstå
function friendlyLoginError(msg) {
  if (msg.includes('Invalid login credentials')) return 'Wrong email or password.';
  if (msg.includes('already registered')) return 'An account with this email already exists. Try logging in instead.';
  if (msg.includes('email rate limit exceeded')) {
    return 'Too many confirmation emails have been sent. Please wait about an hour and try again.';
  }
  const seconds = msg.match(/only request this after (\d+) second/)?.[1];
  if (seconds) return `Please wait ${seconds} seconds and try again.`;
  return msg;
}
