/** Every string tileloom shows. Pass a partial object to `<Dashboard labels>` to translate. */
export interface Labels {
  loading: string;
  refresh: string;
  retry: string;
  empty: string;
  waitingForContext: (missing: string[]) => string;
  queryFailed: string;
  invalidOptions: string;
  unknownWidgetType: (type: string) => string;
  unknownDataSource: (id: string) => string;
  invalidDashboard: string;
  emptyDashboard: string;
  edit: string;
  save: string;
  saving: string;
  cancel: string;
  saveFailed: string;
  unsavedChanges: string;
  moveWidget: (title: string) => string;
  removeWidget: (title: string) => string;
  /** The button on each tile that reopens the wizard for that widget. */
  editWidget: (title: string) => string;
  /** Read by screen readers on each tile's move button. */
  keyboardHint: string;
  /** Announced after a keyboard move. Column and row count from 1. */
  widgetMoved: (title: string, column: number, row: number) => string;
  /** Announced after a keyboard resize, in grid cells. */
  widgetResized: (title: string, width: number, height: number) => string;
  addWidget: string;
  undo: string;
  redo: string;
  /** Announced to screen readers after an undo. */
  changeUndone: string;
  changeRedone: string;
  wizardTitle: string;
  /** The wizard's heading when it changes an existing widget. */
  editWidgetTitle: string;
  wizardStep: (step: number, total: number) => string;
  chooseWidgetType: string;
  chooseData: string;
  widgetSettings: string;
  /** Label of the data source picker for one input slot. */
  dataFor: (slot: string) => string;
  noDataSource: string;
  noMatchingDataSource: (shapes: readonly string[]) => string;
  widgetTitle: string;
  back: string;
  next: string;
  add: string;
  fieldRequired: string;
  notANumber: string;
  wholeNumber: string;
  atLeast: (min: number) => string;
  atMost: (max: number) => string;
  settingsInCode: string;
  /** Announced after a widget is added. */
  widgetAdded: (title: string) => string;
  /** Announced after a widget is changed in the wizard. */
  widgetUpdated: (title: string) => string;
  /** Label of the picker that chooses where a param's value comes from. */
  valueSource: (param: string) => string;
  fixedValue: string;
  /**
   * A context key offered as a param's value: the key's label, or the saved key itself when the
   * wizard doesn't offer it.
   */
  contextValue: (key: string) => string;
  boundToContext: (param: string, key: string) => string;
  /** Names the toolbar button that opens the settings dialog, and heads the dialog. */
  dashboardSettings: string;
  /** Label of the dashboard's title field. */
  dashboardTitle: string;
  /** Label of the picker for how often widgets refetch. */
  autoRefresh: string;
  /** Help text under the auto-refresh picker. */
  autoRefreshHelp: string;
  /** The auto-refresh option for no automatic refresh. */
  autoRefreshOff: string;
  /** An auto-refresh option, from its interval in seconds. */
  autoRefreshEvery: (seconds: number) => string;
  /** Announced after the title or refresh interval changes. */
  dashboardSettingsUpdated: string;
  /** Names the group of filter controls above the grid. */
  filters: string;
  /** The button that puts every filter back to its default. */
  resetFilters: string;
  /** Announced after Reset filters changes something. */
  filtersReset: string;
  /** Announced after a filter's new value applies, with the filter's label. */
  filterApplied: (label: string) => string;
  /** Announced when a filter shows an error, with the filter's label and the error. */
  filterInvalid: (label: string, message: string) => string;
  /** The empty option of a select filter that has no default. */
  filterChoose: string;
  /** Names the first input of a date range filter. */
  filterDateFrom: (label: string) => string;
  /** Names the second input of a date range filter. */
  filterDateTo: (label: string) => string;
  /** Shown between the two inputs of a date range filter. */
  filterDateSeparator: string;
  /** The error for a date range that starts after it ends. */
  filterDateOrder: string;
  /** The error for a date range with only one date filled in. */
  filterDateIncomplete: string;
  /** A filter offered as a param's value in the wizard. */
  variableValue: (filter: string) => string;
  /** The first date of a date range filter, offered as a param's value. */
  variableDateFrom: (filter: string) => string;
  /** The last date of a date range filter, offered as a param's value. */
  variableDateTo: (filter: string) => string;
  /** The option for a saved binding to a filter that's gone or no longer fits the param. */
  variableUnavailable: (ref: string) => string;
  /** The sentence under the picker for a param bound to a filter. */
  boundToVariable: (param: string) => string;
  /** Added when the filter has no default, so the widget has nothing to show at first. */
  boundToVariableWaits: string;
  /** The sentence under the picker for a saved binding to a filter that's gone or doesn't fit. */
  boundToUnavailableVariable: (param: string, ref: string) => string;
  /** The wizard's second step for a form tile. */
  chooseAction: string;
  /** Label of the picker for the action a form tile runs. */
  action: string;
  /** Shown in a form tile whose action the host hasn't registered. */
  unknownAction: (id: string) => string;
  /** The first option of a form input's picker: nothing is bound, so viewers type the value. */
  formViewerFills: string;
  /** Added to the sentence under the picker of a bound form input. */
  formInputLocked: string;
  /** The wizard's summary of the inputs left for viewers, by label. */
  formViewerFields: (fields: string[]) => string;
  formNoInputs: string;
  /** Names the inputs of an action that a form has no control for. */
  formUnsupported: (fields: string[]) => string;
  /** The label of a form input that can be left empty. */
  formOptional: (label: string) => string;
  /** Help text under a form input bound to the page's context. */
  formFromContext: string;
  /** Help text under a form input bound to a filter, with the filter's label. */
  formFromFilter: (filter: string) => string;
  /** How a bound checkbox value reads in a form tile. */
  formYes: string;
  formNo: string;
  /** The question asked before an action marked `confirm: true` runs. */
  confirmAction: (action: string) => string;
  confirm: string;
  /** Announced while an action runs. */
  formWorking: string;
  /** Shown beside the submit button after an action succeeds. */
  actionDone: string;
  /** Announced after an action succeeds, with its name. */
  actionSucceeded: (action: string) => string;
  /**
   * Shown and announced when an action throws anything but an ActionError, or an ActionError with
   * nothing to show.
   */
  actionFailed: string;
  /** Announced when a form has errors, with how many inputs have one. */
  formFixFields: (count: number) => string;
  /** Shown in a form tile while the dashboard is being edited. */
  formEditing: string;
  /** The toolbar button that opens the filter editor, and the editor's heading. */
  editFilters: string;
  /** Shown in the toolbar when the filter editor's code couldn't be downloaded. */
  editFiltersFailed: string;
  /**
   * Shown in the toolbar when the code for moving and resizing tiles couldn't be downloaded,
   * next to a Try again button (`retry`).
   */
  editLayoutFailed: string;
  /**
   * The strings inside the Edit filters dialog. Override any of them. The English defaults load
   * with the dialog, so `defaultLabels` doesn't have this key.
   */
  filterEditor?: Partial<FilterEditorLabels>;
}

/**
 * The strings of the Edit filters dialog. Their English defaults ship with the dialog's own
 * code, which loads when the dialog is first opened, so they are not in `defaultLabels`.
 */
export interface FilterEditorLabels {
  /** Under the heading. */
  intro: string;
  /** Shown instead of the list while the dashboard has no filters. */
  empty: string;
  /** A card's heading while its filter has neither a label nor a name. */
  newFilter: string;
  label: string;
  labelHelp: string;
  name: string;
  nameInvalid: string;
  nameTaken: string;
  /** Why the name and type are read-only, with how many widgets read the filter. */
  inUse: (widgets: number) => string;
  type: string;
  typeText: string;
  typeNumber: string;
  typeSelect: string;
  typeDateRange: string;
  choices: string;
  choicesHelp: string;
  choicesCount: string;
  choiceRepeated: (value: string) => string;
  choiceNoValue: string;
  /** Under choices that were written in code in a form the text box can't show. */
  choicesInCode: string;
  default: string;
  noDefault: string;
  defaultHelp: string;
  remove: string;
  add: string;
  /** Shown in the dialog's status line when Add filter is pressed at 50 filters. */
  limit: string;
  /** Spoken and shown in the dialog after Add filter. */
  added: string;
  /** After Remove, with the filter's label or name. */
  removed: (filter: string) => string;
  /** Announced by the dashboard after the dialog is saved with changes. */
  updated: string;
}

/** "Every minute", "Every 5 minutes": `count` of a unit, with the count left out for one. */
const every = (count: number, unit: string) =>
  count === 1 ? `Every ${unit}` : `Every ${count} ${unit}s`;

export const defaultLabels: Labels = {
  loading: 'Loading',
  refresh: 'Refresh',
  retry: 'Try again',
  empty: 'No data',
  waitingForContext: (missing) => `Waiting for ${missing.join(', ')}`,
  queryFailed: "Couldn't load this widget.",
  invalidOptions: "This widget's settings aren't valid. Edit the widget to fix them.",
  unknownWidgetType: (type) =>
    `This widget's type "${type}" isn't available. It's kept as is when you save.`,
  unknownDataSource: (id) => `The data source "${id}" isn't registered.`,
  invalidDashboard: "This dashboard couldn't be loaded.",
  emptyDashboard: 'This dashboard has no widgets yet.',
  edit: 'Edit',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  saveFailed: "Couldn't save. Your changes are still here, so you can try again.",
  unsavedChanges: 'Unsaved changes',
  moveWidget: (title) => `Move ${title}`,
  removeWidget: (title) => `Remove ${title}`,
  editWidget: (title) => `Edit ${title}`,
  keyboardHint: 'Use the arrow keys to move. Hold Shift and use the arrow keys to resize.',
  widgetMoved: (title, column, row) => `Moved ${title} to column ${column}, row ${row}`,
  widgetResized: (title, width, height) => `Resized ${title} to ${width} by ${height}`,
  addWidget: 'Add widget',
  undo: 'Undo',
  redo: 'Redo',
  changeUndone: 'Change undone',
  changeRedone: 'Change redone',
  wizardTitle: 'Add a widget',
  editWidgetTitle: 'Edit widget',
  wizardStep: (step, total) => `Step ${step} of ${total}`,
  chooseWidgetType: 'Choose a widget',
  chooseData: 'Choose its data',
  widgetSettings: 'Settings',
  dataFor: (slot) => `Data for ${slot}`,
  noDataSource: 'None',
  noMatchingDataSource: (shapes) => `No data source returns ${shapes.join(' or ')} data.`,
  widgetTitle: 'Title',
  back: 'Back',
  next: 'Next',
  add: 'Add',
  fieldRequired: 'Required',
  notANumber: 'Enter a number',
  wholeNumber: 'Enter a whole number',
  atLeast: (min) => `Must be at least ${min}`,
  atMost: (max) => `Must be at most ${max}`,
  settingsInCode: "Some of this widget's settings can only be set in code.",
  widgetAdded: (title) => `Added ${title}`,
  widgetUpdated: (title) => `Updated ${title}`,
  valueSource: (param) => `Where ${param} comes from`,
  fixedValue: 'A value set here',
  contextValue: (key) => `The page's ${key}`,
  boundToContext: (param, key) => `${param} follows the page's ${key}.`,
  dashboardSettings: 'Dashboard settings',
  dashboardTitle: 'Title',
  autoRefresh: 'Auto-refresh',
  autoRefreshHelp:
    'How often widgets fetch fresh data. A widget that sets its own interval keeps it.',
  autoRefreshOff: 'Off',
  autoRefreshEvery: (seconds) => {
    if (seconds % 3600 === 0) return every(seconds / 3600, 'hour');
    if (seconds % 60 === 0) return every(seconds / 60, 'minute');
    return `Every ${seconds} seconds`;
  },
  dashboardSettingsUpdated: 'Dashboard settings updated',
  filters: 'Filters',
  resetFilters: 'Reset filters',
  filtersReset: 'Filters reset',
  filterApplied: (label) => `${label} filter applied`,
  filterInvalid: (label, message) => `${label}: ${message}`,
  filterChoose: 'Choose…',
  filterDateFrom: (label) => `${label}, from`,
  filterDateTo: (label) => `${label}, to`,
  filterDateSeparator: 'to',
  filterDateOrder: 'The start date must be on or before the end date',
  filterDateIncomplete: 'Choose both a start and an end date',
  variableValue: (filter) => `The ${filter} filter`,
  variableDateFrom: (filter) => `The ${filter} filter's start date`,
  variableDateTo: (filter) => `The ${filter} filter's end date`,
  variableUnavailable: (ref) => `"${ref}" (not available)`,
  boundToVariable: (param) => `Viewers set ${param} with this filter.`,
  boundToVariableWaits:
    'The widget waits until a viewer sets the filter. Give the filter a default to show data right away.',
  boundToUnavailableVariable: (param, ref) =>
    `${param} reads a filter named "${ref}", which this dashboard doesn't have or which no longer fits. The widget keeps this until you choose something else.`,
  chooseAction: 'Choose its action',
  action: 'Action',
  unknownAction: (id) => `The action "${id}" isn't registered.`,
  formViewerFills: 'Viewers fill it in',
  formInputLocked: "Viewers see the value but can't change it.",
  formViewerFields: (fields) => `Viewers fill in ${fields.join(', ')}.`,
  formNoInputs: 'This action needs nothing filled in. The tile shows one button.',
  formUnsupported: (fields) =>
    `A form can't ask for ${fields.join(', ')}. The action must work without ${fields.length === 1 ? 'it' : 'them'}.`,
  formOptional: (label) => `${label} (optional)`,
  formFromContext: 'Filled in by this page.',
  formFromFilter: (filter) => `Follows the ${filter} filter.`,
  formYes: 'Yes',
  formNo: 'No',
  confirmAction: (action) => `Go ahead with "${action}"?`,
  confirm: 'Confirm',
  formWorking: 'Working…',
  actionDone: 'Done',
  actionSucceeded: (action) => `${action}: done`,
  actionFailed: "Couldn't finish this. What you entered is still here, so you can try again.",
  formFixFields: (count) => `Fix ${count === 1 ? '1 field' : `${count} fields`} to continue.`,
  formEditing: "Forms don't run while you're editing.",
  editFilters: 'Edit filters',
  editFiltersFailed: "Couldn't open the filter editor. Check your connection and try again.",
  editLayoutFailed: "Couldn't load moving and resizing. Check your connection and try again.",
};
