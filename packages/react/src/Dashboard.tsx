import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as z4 from 'zod/v4/core';
import { useSelector } from '@tanstack/react-store';
import { getBreakpointFromWidth, useContainerWidth, type Layout } from 'react-grid-layout';
import {
  addToLayout,
  addWidget,
  BREAKPOINTS,
  createDataSourceRegistry,
  createWidgetTypeRegistry,
  GRID_COLUMNS,
  layoutForBreakpoint,
  loadDashboard,
  removeWidget,
  replaceWidget,
  updateDashboardSettings,
  updateLayout,
  type AnyDataSource,
  type Breakpoint,
  type Dashboard as DashboardJson,
  type DashboardLayout,
  type DashboardSettings,
  type DashboardVariable,
  type VariableValue,
  type WidgetInstance,
  type WidgetSize,
} from '@tileloom/core';
import { createActionRegistry, type AnyAction } from '@tileloom/core/actions';
import { AlertTriangle, ListFilter, Plus, Redo2, Settings, Undo2 } from 'lucide-react';
import { DashboardContext, type DashboardContextValue } from './dashboard-context';
import type { InputComponents } from './input-components';
import { createDashboardStore, type DashboardMode } from './dashboard-store';
import { FilterBar } from './FilterBar';
import { BREAKPOINT_WIDTHS, gridCells, placeLayout } from './grid-cells';
import type { NudgeKey } from './keyboard-layout';
import { defaultLabels, type Labels } from './labels';
import { buttonClass, cn } from './lib/utils';
import type { ReactWidgetType } from './widget-type';
import { sameValue, seedValues, valueOf, variableValues } from './variable-values';
import { WidgetTile } from './WidgetTile';
import type { NewWidget } from './wizard/AddWidgetDialog';
import type EditFiltersDialog from './wizard/EditFiltersDialog';

// The wizard, its forms, TanStack Form and the keyboard's move and resize maths only load once
// someone edits (decision 14).
const loadWizard = () => import('./wizard/AddWidgetDialog');
const AddWidgetDialog = lazy(() =>
  loadWizard().then((module) => ({ default: module.AddWidgetDialog })),
);
const DashboardSettingsDialog = lazy(() =>
  loadWizard().then((module) => ({ default: module.DashboardSettingsDialog })),
);

// react-grid-layout's grid, with dragging and resizing, loads with the wizard (decision 197).
const loadGrid = () => import('./EditGrid');

export type { DashboardMode };

export interface DashboardProps {
  /** The saved dashboard JSON. Older versions are migrated before rendering. */
  dashboard: DashboardJson;
  // `any` lets widget types with different options schemas share one array.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  widgetTypes: readonly ReactWidgetType<any>[];
  dataSources: readonly AnyDataSource[];
  /**
   * Actions that form tiles can run. Registering one is not access control: `run` must still
   * check permission on the server. Pass a stable array, like `dataSources`. Default: none.
   */
  actions?: readonly AnyAction[];
  /** Values that widget params can bind to with `{ "$ctx": "key" }`. */
  context?: Readonly<Record<string, unknown>>;
  /**
   * An object schema describing `context`. The add-widget wizard offers each of its keys as a
   * value for params of a matching type. Without it, params only take values set in the wizard.
   */
  contextSchema?: z4.$ZodType;
  /** `'view'` or `'edit'`. Pass it with `onModeChange` to control the mode yourself. */
  mode?: DashboardMode;
  /** The starting mode when `mode` isn't controlled. */
  defaultMode?: DashboardMode;
  onModeChange?: (mode: DashboardMode) => void;
  /** Show the Edit button. Defaults to `true`. */
  canEdit?: boolean;
  /**
   * Called with the edited dashboard when the user presses Save. Return a promise to keep the
   * editor open until it settles; if it rejects, the changes stay so the user can try again.
   */
  onSave?: (dashboard: DashboardJson) => void | Promise<void>;
  /** Called with the draft after every edit, for apps that autosave. */
  onChange?: (draft: DashboardJson) => void;
  /**
   * Starting values for the dashboard's variables, by name, for example read from the URL. Read
   * once, when the dashboard mounts. A name the dashboard doesn't declare, or a value that
   * doesn't fit its variable, is ignored and the variable starts at its declared default.
   */
  initialVariables?: Readonly<Record<string, VariableValue>>;
  /**
   * Called when a viewer changes a filter, with every variable that now has a value. Not called
   * on mount. Filter values are never part of the saved dashboard.
   */
  onVariablesChange?: (variables: Record<string, VariableValue>) => void;
  /**
   * Share a TanStack Query cache with your app. Without it the dashboard creates its own. Data
   * already in it is shown on the first render, which is how data fetched on the server reaches
   * the tiles (see `dashboardQueries` in `@tileloom/core/queries`).
   */
  queryClient?: QueryClient;
  /** Override any user-facing string. */
  labels?: Partial<Labels>;
  /**
   * Your own input components for generated forms (the form tile and the add-widget wizard),
   * by field type (`text`, `number`, `boolean`, `select`) or by a format named in the schema.
   * They also draw the filter bar (`date` for each end of a date range) and the text and number
   * boxes of the Edit filters and dashboard settings dialogs. tileloom still renders each label,
   * help text and error. Pass a stable object, like `dataSources`. Default: tileloom's own inputs.
   */
  inputComponents?: InputComponents;
  /** Height of one grid row in pixels. */
  rowHeight?: number;
  className?: string;
}

/** True when a key press belongs to a text field or the wizard, not to the dashboard. */
function typingElsewhere(target: EventTarget): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.closest('input, textarea, select, dialog') !== null;
}

const EMPTY_CONTEXT = Object.freeze({});
const NO_ACTIONS: readonly AnyAction[] = [];

export function Dashboard({
  dashboard,
  widgetTypes,
  dataSources,
  actions = NO_ACTIONS,
  context = EMPTY_CONTEXT,
  contextSchema,
  mode,
  defaultMode = 'view',
  onModeChange,
  canEdit = true,
  onSave,
  onChange,
  initialVariables,
  onVariablesChange,
  queryClient,
  labels,
  inputComponents,
  rowHeight = 48,
  className,
}: DashboardProps) {
  const [ownClient] = useState(() => queryClient ?? new QueryClient());
  // Made once, from the first render's props (decision 118).
  const [store] = useState(() => createDashboardStore(defaultMode, seedValues(initialVariables)));
  const uncontrolledMode = useSelector(store, (state) => state.mode);
  const currentMode = mode ?? uncontrolledMode;
  const editing = currentMode === 'edit';
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const keyboardHintId = useId();
  const [announcement, setAnnouncement] = useState('');
  // Goes up with each filter or form message, so the same message twice in a row is spoken twice.
  const [spoken, setSpoken] = useState(0);
  const [wizardOpen, setWizardOpen] = useState(false);
  // The widget the wizard is changing, or undefined when it's adding one.
  const [wizardWidget, setWizardWidget] = useState<WidgetInstance>();
  // Stays true after the first opening, so the dialog isn't unmounted while it's open.
  const [wizardUsed, setWizardUsed] = useState(false);
  // Undefined until the settings dialog is first opened; it's mounted from then on.
  const [settingsOpen, setSettingsOpen] = useState<boolean>();
  // The Edit filters dialog while it's open. Before that: 0 while its code loads (decision 72),
  // false when that failed, and undefined otherwise.
  const [FilterEditor, setFilterEditor] = useState<typeof EditFiltersDialog | 0 | false>();
  // What to focus in a tile once it has rendered: a selector inside the dashboard and which of
  // its matches. A new widget's move handle, so it can be placed with the keyboard, or the
  // control that had focus when the tiles were drawn again or moved (decisions 150 and 197).
  const focusTile = useRef<[selector: string, match: number] | null>(null);
  // The wizard's module once it has arrived (decision 14): the keyboard's move and resize maths,
  // and the field that draws the host's inputs in the dialogs. Also the keys pressed before that.
  const [wizard, setWizard] = useState<Awaited<ReturnType<typeof loadWizard>>>();
  const waiting = useRef<[WidgetInstance, NudgeKey][]>([]);
  // The drag-and-resize grid's code once it has arrived (decision 197). Undefined until then,
  // false when the download failed and 0 while Try again asks again.
  const [EditGrid, setEditGrid] = useState<
    Awaited<ReturnType<typeof loadGrid>>['default'] | false | 0
  >();
  // The grid the tiles are in. It takes over only in edit mode, so code that lands after Cancel
  // waits for the next Edit, and stays for the page's life, in view mode too.
  const [Grid, setGrid] = useState<Awaited<ReturnType<typeof loadGrid>>['default']>();
  if (mounted && editing && EditGrid && !Grid) setGrid(() => EditGrid);
  // Asked for when editing starts, and again by Try again after a failed download.
  const asking = editing && !EditGrid && EditGrid !== false;
  // The failure message's, for Try again's description.
  const layoutErrorId = keyboardHintId + 'e';
  // One element per tile, made once in the browser, that the tile's contents are drawn into
  // through a portal. The CSS grid's cell and then react-grid-layout's take it in when they
  // mount (`adopt`), so the contents stay mounted when the grid takes over (decision 197).
  const [[host, adopt]] = useState(() => {
    const hosts = new Map<string, HTMLElement>();
    const made = (id: string) =>
      hosts.get(id) ??
      hosts
        .set(id, Object.assign(document.createElement('div'), { className: 'tl:h-full' }))
        .get(id)!;
    return [
      made,
      (cell: HTMLElement | null) => cell?.append(made(cell.dataset.tlWidget!)),
    ] as const;
  });

  const draft = useSelector(store, (state) => state.draft);
  const saving = useSelector(store, (state) => state.saving);
  const saveError = useSelector(store, (state) => state.saveError);
  const canUndo = useSelector(store, (state) => state.past.length > 0);
  const canRedo = useSelector(store, (state) => state.future.length > 0);
  const viewerValues = useSelector(store, (state) => state.filters);

  const types = useMemo(() => createWidgetTypeRegistry(widgetTypes), [widgetTypes]);
  const sources = useMemo(() => createDataSourceRegistry(dataSources), [dataSources]);
  const actionRegistry = useMemo(() => createActionRegistry(actions), [actions]);
  const allLabels = useMemo(() => ({ ...defaultLabels, ...labels }), [labels]);
  const loaded = useMemo(
    () => loadDashboard(dashboard, { widgetTypes: types, dataSources: sources }),
    [dashboard, types, sources],
  );
  // While editing, the draft is what's on screen; it starts as the saved dashboard.
  const current = loaded.ok ? (editing && draft ? draft : loaded.dashboard) : null;

  // Read from the draft too, so a new interval applies to the tiles while still editing.
  const refreshInterval = current?.refreshInterval;
  const variableDefinitions = current?.variables;
  const variables = useMemo(
    () => variableValues(variableDefinitions, viewerValues),
    [variableDefinitions, viewerValues],
  );
  /** Speaks a message from the filter bar or a form tile, or clears the live region when empty. */
  const announce = useCallback((message: string) => {
    setAnnouncement(message);
    if (message) setSpoken((count) => count + 1);
  }, []);

  const value = useMemo<DashboardContextValue>(
    () => ({
      widgetTypes: types,
      dataSources: sources,
      actions: actionRegistry,
      context,
      variableDefinitions,
      variables,
      contextSchema,
      labels: allLabels,
      inputComponents,
      Field: wizard?.Field,
      refreshInterval,
      editing,
      live: mounted,
      announce,
    }),
    [
      types,
      sources,
      actionRegistry,
      context,
      variableDefinitions,
      variables,
      contextSchema,
      allLabels,
      inputComponents,
      wizard,
      refreshInterval,
      editing,
      mounted,
      announce,
    ],
  );

  const layout = useMemo(() => {
    if (!current) return null;
    // A widget missing from `lg` still gets a spot, at its type's default size.
    let result: DashboardLayout = current.layout;
    for (const widget of current.widgets) {
      if (!result.lg.some((item) => item.i === widget.id)) {
        result = addToLayout(result, widget.id, types.get(widget.type)?.defaultSize);
      }
    }
    return result;
  }, [current, types]);

  // react-grid-layout packs only the tiles it draws, so an entry whose widget is gone is left
  // out here too. Said here rather than inside the call, where the build keeps comments and the
  // initial load counts them.
  const layouts = useMemo(
    () =>
      layout
        ? Object.fromEntries(
            BREAKPOINTS.map((bp) => [
              bp,
              placeLayout(
                layoutForBreakpoint(layout, bp).filter((item) =>
                  current!.widgets.some((widget) => widget.id === item.i),
                ),
                GRID_COLUMNS[bp],
              ),
            ]),
          )
        : {},
    [layout, current],
  );

  const setMode = (next: DashboardMode) => {
    if (mode === undefined) store.actions.setMode(next);
    onModeChange?.(next);
  };

  const edit = (change: (base: DashboardJson) => DashboardJson) => {
    if (!current) return;
    const next = change(current);
    store.actions.edit(next);
    onChange?.(next);
  };

  /** Steps back (`undo`) or forward through the edit history. */
  const step = (direction: 'undo' | 'redo') => {
    if (!loaded.ok) return;
    const target = store.actions.step(direction);
    if (target === undefined) return;
    onChange?.(target ?? loaded.dashboard);
    setAnnouncement(direction === 'undo' ? allLabels.changeUndone : allLabels.changeRedone);
  };

  // Listened for on the document while editing: removing a tile leaves focus on <body>, and
  // Ctrl+Z should still undo that. Key presses in the rest of the host page are left alone.
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const target = event.target;
      const inDashboard =
        target === document.body ||
        (target instanceof Node && containerRef.current?.contains(target) === true);
      if (!inDashboard || typingElsewhere(target!)) return;
      const key = event.key.toLowerCase();
      const redo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey);
      if (key !== 'z' && !redo) return;
      event.preventDefault();
      stepRef.current(redo ? 'redo' : 'undo');
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [editing, containerRef]);

  /** Stores what the viewer set and tells the host, when a variable's value really changed. */
  const setFilters = (next: Record<string, unknown>, message: string) => {
    const before = variableValues(variableDefinitions, store.state.filters);
    const after = variableValues(variableDefinitions, next);
    const changed = variableDefinitions?.some(
      ({ name }) => !sameValue(valueOf(before, name), valueOf(after, name)),
    );
    if (!changed) return;
    store.actions.setFilters(next);
    onVariablesChange?.(after);
    announce(message);
  };

  const commitVariable = (variable: DashboardVariable, value: VariableValue | undefined) => {
    const { name } = variable;
    const rest = Object.entries(store.state.filters).filter(([key]) => key !== name);
    // A variable with no value has no entry, so it falls back to having none.
    setFilters(
      Object.fromEntries(value === undefined ? rest : [...rest, [name, value]]),
      allLabels.filterApplied(variable.label ?? name),
    );
  };

  const stopEditing = () => {
    // Otherwise the last edit's message would be spoken again by the next filter change.
    setAnnouncement('');
    setWizardOpen(false);
    setSettingsOpen((open) => (open ? false : open));
    store.actions.stopEditing();
    setMode('view');
  };

  const save = async () => {
    if (!current) return;
    store.actions.saveStarted();
    try {
      await onSave?.(current);
      stopEditing();
    } catch {
      store.actions.saveFailed();
    }
  };

  const currentBreakpoint = () => getBreakpointFromWidth(BREAKPOINT_WIDTHS, width) as Breakpoint;

  const onLayoutEdited = (items: Layout) => {
    const breakpoint = currentBreakpoint();
    edit((base) => updateLayout({ ...base, layout: layout! }, breakpoint, items));
  };

  /** Moves or resizes a tile by grid cells. True when that changed the layout. */
  const applyNudge = (widget: WidgetInstance, key: NudgeKey) => {
    const breakpoint = currentBreakpoint();
    const result = wizard!.nudgeByKey(
      layouts[breakpoint] ?? [],
      widget,
      key,
      GRID_COLUMNS[breakpoint],
      types.get(widget.type),
      allLabels,
    );
    if (!result) return false;
    edit((base) => updateLayout({ ...base, layout: layout! }, breakpoint, result[0]));
    setAnnouncement(result[1]);
    return true;
  };

  // A key pressed before the maths has arrived, or behind one that is still waiting, waits its
  // turn. If the maths can't be loaded the key does nothing.
  const nudge = (widget: WidgetInstance, key: NudgeKey) => {
    if (wizard && !waiting.current.length) applyNudge(widget, key);
    else waiting.current.push([widget, key]);
  };

  // The keys that waited apply here, one per render, so each starts from where the one before
  // left the tile. Leaving edit mode drops them.
  useEffect(() => {
    if (!editing) waiting.current = [];
    while (wizard && waiting.current.length && !applyNudge(...waiting.current.shift()!));
  });

  const openWizard = (widget?: WidgetInstance) => {
    setWizardWidget(widget);
    setWizardUsed(true);
    setWizardOpen(true);
  };

  const saveWidget = (widget: NewWidget, size?: WidgetSize) => {
    if (wizardWidget) update(wizardWidget.id, widget);
    else add(widget, size);
  };

  // The tile keeps its place, and focus goes back to its edit button when the dialog closes.
  const update = (id: string, widget: NewWidget) => {
    edit((base) => replaceWidget(base, id, widget));
    setWizardOpen(false);
    setAnnouncement(
      allLabels.widgetUpdated(widget.title ?? types.get(widget.type)?.name ?? widget.type),
    );
  };

  const add = (widget: NewWidget, size?: WidgetSize) => {
    if (!current) return;
    const next = addWidget(current, widget, size);
    const added = next.widgets.at(-1)!;
    edit(() => next);
    setWizardOpen(false);
    focusTile.current = [`[data-tl-widget="${CSS.escape(added.id)}"] .tl-drag-handle`, 0];
    setAnnouncement(
      allLabels.widgetAdded(added.title ?? types.get(added.type)?.name ?? added.type),
    );
  };

  // One undo step for the whole dialog. Focus goes back to the settings button by itself.
  const saveSettings = (changed: DashboardSettings) => {
    edit((base) => updateDashboardSettings(base, changed));
    setAnnouncement(allLabels.dashboardSettingsUpdated);
  };

  // react-grid-layout renders a new tile a frame or two after the dashboard does, so look for
  // it over a few frames.
  useEffect(() => {
    // A new widget's move handle comes with the grid, so wait for it.
    if (!focusTile.current || (editing && !Grid)) return;
    const [selector, match] = focusTile.current;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const target = containerRef.current?.querySelectorAll<HTMLElement>(selector)[match];
      if (!target && ++tries < 10) {
        frame = requestAnimationFrame(attempt);
      } else {
        // Found, or given up on: a later render must not move focus from where it is by then.
        focusTile.current = null;
        target?.focus();
      }
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  });

  // Edit or Cancel, whichever shows. Each takes the other's place, so pressing one would leave
  // focus on `<body>`.
  const modeButton = useRef<HTMLButtonElement>(null);

  // Start loading the wizard as soon as editing starts, so Add widget opens without a wait.
  useEffect(() => {
    if (editing) loadWizard().then(setWizard, () => {});
    // When the mode changes, focus left on `<body>` goes to the button that now shows. Not on
    // mount, nor when StrictMode runs the effect again: the effect runs with the first render's
    // values then, from before the measurement (decision 197). So `mounted` is left out of the
    // dependencies on purpose.
    if (mounted && document.activeElement === document.body)
      modeButton.current?.focus({ preventScroll: true });
    // Leaving edit mode drops a filter editor that is open, still loading or failed to load, and
    // a failed grid download, so the next Edit asks again.
    return () => {
      setFilterEditor(undefined);
      setEditGrid((grid: typeof EditGrid) => grid || undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  // A failure that lands after editing stopped is forgotten, so the next Edit asks again. The
  // grid itself is kept whenever it lands.
  useEffect(() => {
    if (asking) {
      let asked = true;
      loadGrid().then(
        (module) => setEditGrid(() => module.default),
        () => asked && setEditGrid(false),
      );
      return () => {
        asked = false;
      };
    }
  }, [asking]);

  // The dialogs' fields use the host's inputs, so their frame starts loading with the wizard, before
  // a dialog can open (decision 191).
  useEffect(() => wizard?.warm(inputComponents), [wizard, inputComponents]);

  // Loaded here and not with `lazy`, so a failed download shows a message instead of throwing.
  const openFilters = () => {
    setFilterEditor(0);
    void import('./wizard/EditFiltersDialog')
      .then(
        (module) => module.default,
        () => false as const,
      )
      // Unless editing stopped in the meantime.
      .then((next) => setFilterEditor((now: typeof FilterEditor) => (now === 0 ? next : now)));
  };

  // The ref of the CSS grid drawn before the measurement. At the measurement the tiles' contents
  // move into their portals and are mounted again, so a control of a widget's own that has focus,
  // such as a sort button in a table, would leave it on `<body>`. React calls this with `null`
  // while the old tiles are still in the document, which is the moment to note where focus is:
  // in which tile, and at which place among the elements of its body (decision 150). The grid's
  // own hand-over keeps the contents, and EditGrid puts focus back itself (decision 197).
  const keepFocus = (grid: HTMLElement | null) => {
    const active = document.activeElement;
    const id = active?.closest<HTMLElement>('[data-tl-widget]')?.dataset.tlWidget;
    if (grid || !id) return;
    const selector = `[data-tl-widget="${CSS.escape(id)}"] [aria-busy] *`;
    // Not found when focus is in another dashboard's tile, or when this dashboard is going away.
    const match = [...(containerRef.current?.querySelectorAll(selector) ?? [])].indexOf(active!);
    if (match >= 0) focusTile.current = [selector, match];
  };

  let content;
  let portals;
  if (!loaded.ok) {
    content = (
      <div
        role="alert"
        className="tl:flex tl:items-start tl:gap-2 tl:rounded-[var(--tl-radius,0.75rem)] tl:border tl:border-destructive tl:p-4 tl:text-sm"
      >
        <AlertTriangle aria-hidden size={18} className="tl:shrink-0 tl:text-destructive" />
        <div>
          <p className="tl:font-semibold">{allLabels.invalidDashboard}</p>
          <ul className="tl:mt-1 tl:text-muted-foreground">
            {loaded.errors.map((issue) => (
              <li key={`${issue.path}:${issue.message}`}>
                <code>{issue.path}</code>: {issue.message}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  } else if (current!.widgets.length === 0) {
    content = (
      <p className="tl:p-8 tl:text-center tl:text-sm tl:text-muted-foreground">
        {allLabels.emptyDashboard}
      </p>
    );
  } else {
    // The same places before and after the width is known. The tiles sit in a CSS grid, in the
    // HTML a server sends too, without tileloom's own buttons until the measurement (decision
    // 100). From the measurement on, each tile is drawn through a portal into its own element,
    // which its cell takes in. react-grid-layout takes over in the same places once its code
    // has arrived, the first time someone edits, and the tiles stay mounted (decision 197). The
    // cells' marker classes repeat what .tl-grid already sets, so the page's element CSS
    // doesn't reach them before or after (decision 194).
    const tile = (widget: WidgetInstance) => (
      <WidgetTile
        widget={widget}
        gridReady={!!Grid}
        onRemove={() => edit((base) => removeWidget(base, widget.id))}
        onEdit={() => openWizard(widget)}
        onNudge={(key) => nudge(widget, key)}
        keyboardHintId={keyboardHintId}
      />
    );
    portals =
      mounted &&
      current!.widgets.map((widget) => createPortal(tile(widget), host(widget.id), widget.id));
    const tiles = current!.widgets.map((widget) => (
      <div
        key={widget.id}
        data-tl-widget={widget.id}
        className="tl:min-w-0"
        style={Grid ? undefined : gridCells(layouts, widget.id)}
        ref={mounted ? adopt : undefined}
      >
        {!mounted && tile(widget)}
      </div>
    ));
    content = Grid ? (
      <Grid
        editing={editing}
        width={width}
        layouts={layouts}
        breakpoints={BREAKPOINT_WIDTHS}
        cols={GRID_COLUMNS}
        rowHeight={rowHeight}
        onEdited={onLayoutEdited}
        host={host}
      >
        {tiles}
      </Grid>
    ) : (
      <div
        // Drawn again at the measurement, so keepFocus sees the tiles drawn before it go.
        key={+mounted}
        className="tl-grid tl:grid"
        style={{ gridAutoRows: rowHeight }}
        ref={mounted ? undefined : keepFocus}
      >
        {tiles}
      </div>
    );
  }

  const title = loaded.ok ? current!.title : undefined;
  const showToolbar = loaded.ok && (Boolean(title) || canEdit || editing);

  return (
    <QueryClientProvider client={queryClient ?? ownClient}>
      <DashboardContext.Provider value={value}>
        <section
          ref={containerRef}
          aria-label={title}
          className={cn('tl-root tl:relative tl:flex tl:w-full tl:flex-col tl:gap-3', className)}
        >
          {showToolbar && (
            <div className="tl:flex tl:flex-wrap tl:items-center tl:gap-2">
              {/* The basis keeps a title readable in a narrow toolbar: it wraps onto its own line. */}
              <h2
                className={cn(
                  'tl:min-w-0 tl:flex-1 tl:truncate tl:text-lg tl:font-semibold',
                  title && 'tl:basis-40',
                )}
              >
                {title}
              </h2>
              {editing ? (
                <>
                  {saveError || EditGrid === false || FilterEditor === false ? (
                    <p role="alert" id={layoutErrorId} className="tl:text-sm tl:text-destructive">
                      {saveError
                        ? allLabels.saveFailed
                        : EditGrid === false
                          ? allLabels.editLayoutFailed
                          : allLabels.editFiltersFailed}
                    </p>
                  ) : (
                    draft && (
                      <p className="tl:text-sm tl:text-muted-foreground">
                        {allLabels.unsavedChanges}
                      </p>
                    )
                  )}
                  {/* After a failed download (false) and while it asks again (0): it stays then,
                      so focus stays on it, and is described by the message only while that
                      shows (decision 197). */}
                  {EditGrid !== undefined && !EditGrid && !saveError && (
                    <button
                      type="button"
                      onClick={() => setEditGrid(0)}
                      aria-disabled={EditGrid === 0 || undefined}
                      aria-describedby={EditGrid === 0 ? undefined : layoutErrorId}
                      className={cn(
                        buttonClass,
                        'tl:border tl:border-border tl:px-3 tl:py-1.5 tl:aria-disabled:cursor-default tl:aria-disabled:opacity-50',
                      )}
                    >
                      {allLabels.retry}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => step('undo')}
                    disabled={!canUndo || saving}
                    aria-keyshortcuts="Control+Z Meta+Z"
                    className={cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1.5')}
                  >
                    <Undo2 aria-hidden size={14} />
                    {allLabels.undo}
                  </button>
                  <button
                    type="button"
                    onClick={() => step('redo')}
                    disabled={!canRedo || saving}
                    aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
                    className={cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1.5')}
                  >
                    <Redo2 aria-hidden size={14} />
                    {allLabels.redo}
                  </button>
                  {types.list().length > 0 && (
                    <button
                      type="button"
                      onClick={() => openWizard()}
                      className={cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1.5')}
                    >
                      <Plus aria-hidden size={14} />
                      {allLabels.addWidget}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openFilters}
                    disabled={saving}
                    aria-busy={FilterEditor === 0 || undefined}
                    className={cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1.5')}
                  >
                    <ListFilter aria-hidden size={14} />
                    {allLabels.editFilters}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    disabled={saving}
                    aria-label={allLabels.dashboardSettings}
                    title={allLabels.dashboardSettings}
                    className={cn(
                      buttonClass,
                      'tl:self-stretch tl:border tl:border-border tl:px-2.5',
                    )}
                  >
                    <Settings aria-hidden size={14} />
                  </button>
                  <button
                    type="button"
                    ref={modeButton}
                    onClick={stopEditing}
                    disabled={saving}
                    className={cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1.5')}
                  >
                    {allLabels.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void save()}
                    disabled={saving}
                    className={cn(
                      buttonClass,
                      'tl:bg-primary tl:px-3 tl:py-1.5 tl:text-primary-foreground tl:hover:bg-primary tl:hover:text-primary-foreground tl:hover:opacity-90',
                    )}
                  >
                    {saving ? allLabels.saving : allLabels.save}
                  </button>
                </>
              ) : (
                canEdit && (
                  <button
                    type="button"
                    ref={modeButton}
                    onClick={() => setMode('edit')}
                    className={cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1.5')}
                  >
                    {allLabels.edit}
                  </button>
                )
              )}
            </div>
          )}
          {loaded.ok && variableDefinitions && variableDefinitions.length > 0 && (
            <FilterBar
              onCommit={commitVariable}
              onReset={() => setFilters({}, allLabels.filtersReset)}
              announce={announce}
            />
          )}
          {content}
          {portals}
          {editing && (
            <p id={keyboardHintId} hidden>
              {allLabels.keyboardHint}
            </p>
          )}
          {editing && wizardUsed && (
            <Suspense fallback={null}>
              <AddWidgetDialog
                open={wizardOpen}
                widget={wizardWidget}
                onClose={() => setWizardOpen(false)}
                onSave={saveWidget}
              />
            </Suspense>
          )}
          {editing && settingsOpen !== undefined && (
            <Suspense fallback={null}>
              <DashboardSettingsDialog
                open={settingsOpen}
                settings={{ title, refreshInterval }}
                onClose={() => setSettingsOpen(false)}
                onSave={saveSettings}
              />
            </Suspense>
          )}
          {editing && FilterEditor && (
            <FilterEditor
              dashboard={current!}
              onClose={() => setFilterEditor(undefined)}
              onSave={edit}
            />
          )}
          <p aria-live="polite" className="tl:sr-only">
            <span key={spoken}>{announcement}</span>
          </p>
        </section>
      </DashboardContext.Provider>
    </QueryClientProvider>
  );
}
