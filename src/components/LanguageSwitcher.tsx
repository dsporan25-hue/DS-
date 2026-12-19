import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES, getLanguageMeta } from '../types';

interface LanguageSwitcherProps {
  value: string;
  onChange: (langName: string) => void;
  label?: string;
  compact?: boolean;
  align?: 'left' | 'right';
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  value,
  onChange,
  label,
  compact = false,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const activeMeta = getLanguageMeta(value);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={label || 'Switch Language'}
        className={`inline-flex items-center gap-2 rounded-xl border border-neutral-300/80 bg-white/90 text-xs font-semibold text-neutral-800 transition-colors hover:border-[#FF2D46] hover:text-[#FF2D46] dark:border-[#2A2C37] dark:bg-[#151720]/90 dark:text-neutral-100 whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-h-[36px] px-2.5 py-1.5' : 'min-h-[40px] px-3 py-2'
        }`}
      >
        <Globe className="h-3.5 w-3.5 text-[#FF2D46] shrink-0" />
        <span className="font-story max-w-[92px] truncate">{activeMeta.nativeName}</span>
        {!compact && label && (
          <span className="hidden sm:inline text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
            {activeMeta.code.toUpperCase()}
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-[#2A2C37] dark:bg-[#12131A] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {label && (
            <div className="border-b border-neutral-200 px-3.5 py-2 text-[11px] font-semibold text-neutral-500 dark:border-[#232530] dark:text-neutral-400">
              {label}
            </div>
          )}
          <div className="max-h-72 overflow-y-auto p-1.5">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const selected = lang.name === activeMeta.name;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(lang.name);
                    setOpen(false);
                  }}
                  className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#FF2D46]/12 text-[#FF2D46] font-semibold'
                      : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-[#1B1D27]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-story truncate text-[13px]">{lang.nativeName}</span>
                    <span className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                      {lang.name}
                    </span>
                  </div>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#FF2D46]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

interface QuickBnEnToggleProps {
  value: string;
  onChange: (langName: 'Bengali' | 'English') => void;
  size?: 'sm' | 'md';
  tone?: 'default' | 'darkOverlay';
}

export const QuickBnEnToggle: React.FC<QuickBnEnToggleProps> = ({
  value,
  onChange,
  size = 'sm',
  tone = 'default',
}) => {
  const isBn = value === 'Bengali';
  const isEn = value === 'English';

  const containerCls =
    tone === 'darkOverlay'
      ? 'border-white/20 bg-black/50 backdrop-blur-sm'
      : 'border-neutral-300/80 bg-neutral-100 dark:border-[#2A2C37] dark:bg-[#151720]';

  const inactiveCls =
    tone === 'darkOverlay'
      ? 'text-neutral-200 hover:text-white'
      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white';

  const btnSize = size === 'sm' ? 'min-h-[30px] px-2.5 text-[11px]' : 'min-h-[36px] px-3 text-xs';

  return (
    <div
      role="group"
      aria-label="বাংলা / English language switch"
      className={`inline-flex items-center rounded-xl border p-0.5 shrink-0 ${containerCls}`}
    >
      <button
        type="button"
        onClick={() => onChange('Bengali')}
        aria-pressed={isBn}
        className={`font-story rounded-[9px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${btnSize} ${
          isBn ? 'bg-[#FF2D46] text-white' : inactiveCls
        }`}
      >
        বাংলা
      </button>
      <button
        type="button"
        onClick={() => onChange('English')}
        aria-pressed={isEn}
        className={`rounded-[9px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${btnSize} ${
          isEn ? 'bg-[#FF2D46] text-white' : inactiveCls
        }`}
      >
        EN
      </button>
    </div>
  );
};

