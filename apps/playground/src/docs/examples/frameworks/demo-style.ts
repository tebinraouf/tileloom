// ExampleDashboard is plain HTML outside the dashboard, as it would be in a new app. These rules
// only tidy its picker for the docs pages that show it; the dashboard itself is left alone.
export const EXAMPLE_DEMO_STYLE =
  '[&>div]:flex [&>div]:flex-col [&>div]:gap-3 [&_label]:text-sm [&_label]:font-medium [&>div>p]:text-sm [&>div>p]:text-stone-600 dark:[&>div>p]:text-stone-400 [&>div>label>select]:ml-1 [&>div>label>select]:max-w-full [&>div>label>select]:rounded-md [&>div>label>select]:border [&>div>label>select]:border-stone-400 [&>div>label>select]:bg-transparent [&>div>label>select]:px-2 [&>div>label>select]:py-1';
