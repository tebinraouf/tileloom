import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest globals are off, so Testing Library can't register its own cleanup.
afterEach(cleanup);

// jsdom has no canvas and logs a warning each time one is asked for. Chart colours fall back
// to the CSS value when there is no canvas, which is what the tests check.
// A test that runs without a DOM, as a server does, has no canvas to speak of.
if (typeof HTMLCanvasElement !== 'undefined') HTMLCanvasElement.prototype.getContext = () => null;
