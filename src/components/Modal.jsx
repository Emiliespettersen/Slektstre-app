import { X } from 'lucide-react';

// Et vindu som legger seg over resten av siden.
export default function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-30 bg-emerald-950/40 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-[#fdf6e3] w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 slide-up"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="display-font text-2xl">{title}</h2>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-emerald-900/10"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
