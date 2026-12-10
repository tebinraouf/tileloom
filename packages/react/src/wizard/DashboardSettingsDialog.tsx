import { useId, useRef, useState, type FormEvent } from 'react';
import type { DashboardSettings } from '@tileloom/core';
import { useDashboardContext } from '../dashboard-context';
import { buttonClass, cn } from '../lib/utils';
import { FieldInput, inputClass } from './FieldInput';
import { ModalDialog } from './ModalDialog';

/** The refresh intervals the dialog offers, in seconds. */
const PRESETS = [10, 30, 60, 300, 900, 1800, 3600];

interface DashboardSettingsDialogProps {
  open: boolean;
  /** The dashboard's current settings, which fill the form in. */
  settings: DashboardSettings;
  onClose: () => void;
  /** Gets only the settings that changed. It isn't called when none did. */
  onSave: (changed: DashboardSettings) => void;
}

/** The dashboard's title and refresh interval, in a modal dialog. */
export function DashboardSettingsDialog({
  open,
  settings,
  onClose,
  onSave,
}: DashboardSettingsDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  return (
    <ModalDialog dialogRef={ref} open={open} onClose={onClose} labelledBy={headingId}>
      <SettingsForm
        headingId={headingId}
        initial={settings}
        onCancel={onClose}
        onSave={(changed) => {
          ref.current?.close();
          if (Object.keys(changed).length > 0) onSave(changed);
        }}
      />
    </ModalDialog>
  );
}

function SettingsForm({
  headingId,
  initial,
  onCancel,
  onSave,
}: {
  headingId: string;
  initial: DashboardSettings;
  onCancel: () => void;
  onSave: (changed: DashboardSettings) => void;
}) {
  const { labels } = useDashboardContext();
  const id = useId();
  const [title, setTitle] = useState(initial.title ?? '');
  const [seconds, setSeconds] = useState(String(initial.refreshInterval ?? ''));

  // An interval set in code that isn't a preset gets its own option, so saving keeps it.
  const saved = initial.refreshInterval;
  const choices =
    saved === undefined || PRESETS.includes(saved)
      ? PRESETS
      : [...PRESETS, saved].sort((a, b) => a - b);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const changed: DashboardSettings = {};
    if (title.trim() !== (initial.title ?? '').trim()) changed.title = title;
    if (seconds !== String(saved ?? '')) {
      changed.refreshInterval = seconds === '' ? undefined : Number(seconds);
    }
    onSave(changed);
  };

  return (
    <form noValidate onSubmit={submit} className="tl:flex tl:flex-col tl:gap-4 tl:p-5">
      <h2 id={headingId} className="tl:text-base tl:font-semibold">
        {labels.dashboardSettings}
      </h2>
      <div className="tl:flex tl:flex-col tl:gap-3">
        <FieldInput
          field={{ key: 'title', label: labels.dashboardTitle, kind: 'text', required: false }}
          value={title}
          onChange={setTitle}
        />
        <div className="tl:flex tl:flex-col tl:gap-1.5 tl:text-sm">
          <label htmlFor={id} className="tl:font-medium">
            {labels.autoRefresh}
          </label>
          <select
            id={id}
            value={seconds}
            aria-describedby={`${id}-help`}
            onChange={(event) => setSeconds(event.target.value)}
            className={inputClass}
          >
            <option value="">{labels.autoRefreshOff}</option>
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                {labels.autoRefreshEvery(choice)}
              </option>
            ))}
          </select>
          <p id={`${id}-help`} className="tl:text-xs tl:text-muted-foreground">
            {labels.autoRefreshHelp}
          </p>
        </div>
      </div>
      <footer className="tl:flex tl:flex-wrap tl:items-center tl:justify-end tl:gap-2">
        <button
          type="button"
          onClick={onCancel}
          className={cn(buttonClass, 'tl:me-auto tl:border tl:border-border tl:px-3 tl:py-1.5')}
        >
          {labels.cancel}
        </button>
        <button
          type="submit"
          className={cn(
            buttonClass,
            'tl:bg-primary tl:px-3 tl:py-1.5 tl:text-primary-foreground tl:hover:bg-primary tl:hover:text-primary-foreground tl:hover:opacity-90',
          )}
        >
          {labels.save}
        </button>
      </footer>
    </form>
  );
}
