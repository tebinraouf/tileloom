import { useEffect, useState } from 'react';

/** Decorative: a few tiles that rearrange themselves every few seconds. */
const ARRANGEMENTS = [
  [
    [0, 0, 2, 1],
    [2, 0, 2, 2],
    [0, 1, 1, 2],
    [1, 1, 1, 1],
    [1, 2, 3, 1],
  ],
  [
    [0, 0, 1, 1],
    [1, 0, 3, 1],
    [0, 1, 2, 2],
    [2, 1, 2, 1],
    [2, 2, 2, 1],
  ],
  [
    [0, 0, 4, 1],
    [0, 1, 1, 1],
    [1, 1, 1, 2],
    [2, 1, 2, 2],
    [0, 2, 1, 1],
  ],
] as const;

const TILE_STYLES = [
  'bg-amber-300',
  'bg-sky-300',
  'bg-rose-300',
  'bg-emerald-300',
  'bg-violet-300',
];

export function HeroLoom() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setStep((s) => (s + 1) % ARRANGEMENTS.length), 2600);
    return () => clearInterval(timer);
  }, []);

  return (
    <div aria-hidden className="relative aspect-[4/3] w-full max-w-md">
      {ARRANGEMENTS[step]!.map(([x, y, w, h], index) => (
        <div
          key={index}
          className="absolute p-1.5 transition-all duration-700 ease-[cubic-bezier(.6,-0.2,.3,1.3)]"
          style={{
            left: `${x * 25}%`,
            top: `${y * 33.333}%`,
            width: `${w * 25}%`,
            height: `${h * 33.333}%`,
          }}
        >
          <div
            className={`h-full rounded-2xl ${TILE_STYLES[index]} shadow-[0_3px_0_rgb(0_0_0/0.15)] ring-1 ring-black/5`}
          >
            <div className="flex h-full flex-col justify-end gap-1 p-3">
              <span className="h-1.5 w-1/2 rounded-full bg-black/15" />
              <span className="h-1.5 w-1/3 rounded-full bg-black/10" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
