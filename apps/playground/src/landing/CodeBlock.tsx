import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CodeBlock({
  code,
  label,
  scroll = false,
}: {
  code: string;
  label: string;
  /** Cap the height and scroll inside the block. For whole files. */
  scroll?: boolean;
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const show = (next: 'copied' | 'failed') => {
    setStatus(next);
    setTimeout(() => setStatus('idle'), 2000);
  };
  return (
    <div className="relative overflow-hidden rounded-2xl bg-stone-900 text-stone-100 shadow-lg ring-1 ring-stone-800">
      <div className="flex items-center justify-between gap-2 border-b border-stone-800 px-4 py-2 text-xs text-stone-400">
        {/* A long file path wraps instead of pushing Copy off a narrow screen. */}
        <span className="min-w-0 font-mono break-all">{label}</span>
        <button
          type="button"
          onClick={() => {
            // Browsers refuse clipboard writes on some pages; say so instead of doing nothing.
            navigator.clipboard.writeText(code).then(
              () => show('copied'),
              () => show('failed'),
            );
          }}
          className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          {status === 'copied' ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          <span aria-live="polite">
            {status === 'copied' ? 'Copied' : status === 'failed' ? 'Couldn’t copy' : 'Copy'}
          </span>
        </button>
      </div>
      {/* Focusable so keyboard users can scroll code that overflows. */}
      <pre
        tabIndex={0}
        role="group"
        aria-label={label}
        className={`overflow-auto p-4 font-mono text-[13px] leading-relaxed focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-300 ${scroll ? 'max-h-[28rem]' : ''}`}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}
