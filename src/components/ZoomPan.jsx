import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';

const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// Gjør innholdet mulig å zoome og flytte rundt på:
//  - knappene + / − / "tilpass" nede til venstre
//  - klyp med to fingre (mobil) eller på styreflaten (Mac)
//  - ctrl/cmd + scrollehjul for å zoome, vanlig scrolling flytter
//  - dra med musa eller én finger for å flytte
export default function ZoomPan({ children }) {
  const viewportRef = useRef(null); // det synlige vinduet
  const contentRef = useRef(null);  // det som zoomes
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);     // siste verdi, brukt i event-handlere
  viewRef.current = view;

  // Zoom med en faktor rundt et punkt (px, py) i vinduet, så punktet blir stående stille
  const zoomAt = useCallback((factor, px, py) => {
    setView((v) => {
      const scale = clamp(v.scale * factor, MIN_SCALE, MAX_SCALE);
      const k = scale / v.scale;
      return { scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  const zoomCenter = (factor) => {
    const r = viewportRef.current.getBoundingClientRect();
    zoomAt(factor, r.width / 2, r.height / 2);
  };

  // Tilpass: hele treet får plass i vinduet, midtstilt
  const fit = useCallback(() => {
    const vp = viewportRef.current;
    const content = contentRef.current;
    if (!vp || !content) return;
    const w = content.offsetWidth;
    const h = content.offsetHeight;
    const scale = clamp(Math.min(vp.clientWidth / w, vp.clientHeight / h, 1), MIN_SCALE, MAX_SCALE);
    setView({ scale, x: (vp.clientWidth - w * scale) / 2, y: Math.max(0, (vp.clientHeight - h * scale) / 2) });
  }, []);

  // Tilpass første gang treet vises
  useLayoutEffect(() => { fit(); }, [fit]);

  // Scrollehjul og styreflate. Må legges til manuelt for å kunne stoppe
  // nettleserens egen zoom (preventDefault virker ikke i Reacts onWheel).
  useEffect(() => {
    const vp = viewportRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const r = vp.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        // Klyp på styreflaten kommer som ctrl + wheel
        zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // ---------- Dra og klyp med mus / fingre ----------
  const pointers = useRef(new Map()); // pointerId -> { x, y }
  const dragged = useRef(false);      // har vi flyttet nok til at det ikke er et klikk?
  const pinchDist = useRef(null);

  const onPointerDown = (e) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged.current = false;
    pinchDist.current = null;
  };

  const onPointerMove = (e) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, now);

    if (pointers.current.size === 2) {
      // To fingre: zoom etter hvor mye avstanden mellom dem endrer seg
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist.current) {
        const r = viewportRef.current.getBoundingClientRect();
        zoomAt(dist / pinchDist.current, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      }
      pinchDist.current = dist;
      dragged.current = true;
      return;
    }

    const dx = now.x - prev.x;
    const dy = now.y - prev.y;
    if (!dragged.current && Math.abs(dx) + Math.abs(dy) < 3) return;
    if (!dragged.current) viewportRef.current.setPointerCapture(e.pointerId);
    dragged.current = true;
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  };

  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    pinchDist.current = null;
  };

  // Hvis du dro i treet, skal ikke slippet telle som et klikk på en person
  const onClickCapture = (e) => {
    if (dragged.current) {
      e.stopPropagation();
      dragged.current = false;
    }
  };

  return (
    <div
      ref={viewportRef}
      className="relative overflow-hidden cursor-grab active:cursor-grabbing select-none"
      style={{ height: 'calc(100vh - 105px)', touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={onClickCapture}
    >
      <div
        ref={contentRef}
        className="absolute top-0 left-0 w-max"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, transformOrigin: '0 0' }}
      >
        {children}
      </div>

      {/* Zoomknapper */}
      <div className="absolute bottom-6 left-6 z-10 flex flex-col kort !bg-white overflow-hidden"
        onPointerDown={(e) => e.stopPropagation()}>
        <ZoomButton title="Zoom inn" onClick={() => zoomCenter(1.25)}><Plus size={20} /></ZoomButton>
        <div className="text-[11px] text-center font-semibold text-emerald-900/60 py-1 border-y border-emerald-900/10">
          {Math.round(view.scale * 100)}%
        </div>
        <ZoomButton title="Zoom ut" onClick={() => zoomCenter(0.8)}><Minus size={20} /></ZoomButton>
        <ZoomButton title="Tilpass til skjermen" onClick={fit}><Maximize size={18} /></ZoomButton>
      </div>
    </div>
  );
}

function ZoomButton({ title, onClick, children }) {
  return (
    <button title={title} onClick={onClick}
      className="w-11 h-11 flex items-center justify-center hover:bg-emerald-900/10 active:bg-emerald-900/20">
      {children}
    </button>
  );
}
