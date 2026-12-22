import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTipProps {
  title: string;
  text: string;
  align?: 'left' | 'right';
}

export const InfoTip: React.FC<InfoTipProps> = ({ title, text, align = 'left' }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={title}
        title={title}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200/70 hover:text-emerald-600 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          className={`absolute top-full z-40 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="font-semibold text-slate-900 dark:text-white">{title}</div>
          <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">{text}</p>
        </div>
      )}
    </div>
  );
};
