import { genderColor, initials } from '../lib/people';

// Runde bildet til en person, eller initialene hvis det ikke finnes bilde.
export default function Avatar({ person, size = 56 }) {
  const style = { width: size, height: size, fontSize: size * 0.36 };
  if (person.photo) {
    return <img src={person.photo} alt="" style={style} className="rounded-full object-cover shrink-0" />;
  }
  return (
    <div style={{ ...style, background: genderColor(person.gender) }}
      className="rounded-full shrink-0 flex items-center justify-center font-bold text-emerald-950/70">
      {initials(person) || '?'}
    </div>
  );
}
