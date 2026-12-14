// The playground doesn't install Next.js. This declares the one function the Next.js guide's
// examples import from it, so the rest of each file is still type-checked against tileloom.
// The files are run for real in a new create-next-app project before the page ships.
declare module 'next/server' {
  export function connection(): Promise<void>;
}
