import { expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from './Dashboard';
import { hostInputs } from './test/host-inputs';

// The host-input frame arrives when the test lets it, while focus is in another filter bar.
const chunk = vi.hoisted(() => {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  return { arrive, arrived };
});
vi.mock('./wizard/HostField', async (original) => {
  await chunk.arrived;
  return original();
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [{ name: 'q', type: 'text', label: 'Search' }],
  layout: { lg: [] },
  widgets: [],
};

const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

it('stops waiting for focus to leave the filter bars when the bar unmounts', async () => {
  const page = (show: boolean) => (
    <>
      <div className="tl-filters">
        <input aria-label="Other" />
      </div>
      {show && (
        <Dashboard
          dashboard={dashboard}
          widgetTypes={[]}
          dataSources={[]}
          inputComponents={hostInputs}
          queryClient={new QueryClient()}
        />
      )}
    </>
  );
  const { rerender } = render(page(true));
  await act(() => vi.dynamicImportSettled());
  // Focus is in another dashboard's filter bar when the frame arrives, so the swap waits.
  act(() => screen.getByRole('textbox', { name: 'Other' }).focus());
  const timers = vi.spyOn(globalThis, 'setTimeout');
  await act(async () => {
    chunk.arrive();
    await vi.dynamicImportSettled();
  });
  await wait(300);
  const polls = () => timers.mock.calls.filter(([, ms]) => ms === 250).length;
  expect(polls()).toBeGreaterThan(0);

  rerender(page(false));
  const before = polls();
  await wait(600);
  expect(polls()).toBe(before);
  expect(screen.getByRole('textbox', { name: 'Other' })).toHaveFocus();
  timers.mockRestore();
});
