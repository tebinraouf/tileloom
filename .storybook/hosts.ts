import type { CSSProperties } from 'react';

// Simulated host pages. tileloom has no theme of its own, so stories render inside one of these
// to show how it picks up the page around it.
export const HOSTS = {
  light: {
    title: 'Light page',
    style: {
      background: '#ffffff',
      color: '#18181b',
      colorScheme: 'light',
      fontFamily: 'system-ui, sans-serif',
    },
  },
  dark: {
    title: 'Dark page',
    style: {
      background: '#0f1115',
      color: '#e6e6e6',
      colorScheme: 'dark',
      fontFamily: 'system-ui, sans-serif',
    },
  },
  brand: {
    title: 'Custom --tl-* tokens',
    style: {
      background: '#fdf8f3',
      color: '#3b2f2f',
      colorScheme: 'light',
      fontFamily: 'Georgia, serif',
      '--tl-primary': '#7c3aed',
      '--tl-primary-foreground': '#ffffff',
      '--tl-border': '#e7d8c9',
      '--tl-radius': '2px',
    },
  },
  shadcn: {
    title: 'shadcn app (themes/shadcn.css)',
    style: {
      '--background': 'oklch(0.21 0.034 264.665)',
      '--foreground': 'oklch(0.985 0.002 247.839)',
      '--card': 'oklch(0.278 0.033 256.848)',
      '--card-foreground': 'oklch(0.985 0.002 247.839)',
      '--popover': 'oklch(0.278 0.033 256.848)',
      '--popover-foreground': 'oklch(0.985 0.002 247.839)',
      '--primary': 'oklch(0.546 0.245 262.881)',
      '--primary-foreground': 'oklch(0.985 0.002 247.839)',
      '--secondary': 'oklch(0.373 0.034 259.733)',
      '--secondary-foreground': 'oklch(0.985 0.002 247.839)',
      '--muted': 'oklch(0.373 0.034 259.733)',
      '--muted-foreground': 'oklch(0.707 0.022 261.325)',
      '--accent': 'oklch(0.373 0.034 259.733)',
      '--accent-foreground': 'oklch(0.985 0.002 247.839)',
      '--destructive': 'oklch(0.704 0.191 22.216)',
      '--border': 'oklch(1 0 0 / 10%)',
      '--input': 'oklch(1 0 0 / 15%)',
      '--ring': 'oklch(0.551 0.027 264.364)',
      '--radius': '0.75rem',
      background: 'oklch(0.21 0.034 264.665)',
      color: 'oklch(0.985 0.002 247.839)',
      colorScheme: 'dark',
      fontFamily: 'system-ui, sans-serif',
    },
  },
} satisfies Record<string, { title: string; style: CSSProperties & Record<`--${string}`, string> }>;

export type HostName = keyof typeof HOSTS;
