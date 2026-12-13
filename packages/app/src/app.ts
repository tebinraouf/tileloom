import { fieldInfo } from './fields';
import type { AnyCatalog, PageSpec, ResourceSpec, StateDeclaration, View } from './spec';

/** One route of the app, with the view it shows. */
export interface Route {
  /** The page or resource it came from, and for a resource which of its pages. */
  name: string;
  path: string;
  title: string;
  view: View<AnyCatalog, string>;
}

export interface App<C extends AnyCatalog = AnyCatalog> {
  catalog: C;
  title: string;
  state: Record<string, StateDeclaration<C>>;
  routes: Route[];
  nav: { name: string; path: string; title: string }[];
}

export class AppSpecError extends Error {
  constructor(readonly problems: string[]) {
    super(`The app spec has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
    this.name = 'AppSpecError';
  }
}

type StateNames<State> = Extract<keyof State, string>;

/**
 * Turns a spec into an app: the routes, the navigation and the shared state, after checking that
 * everything the spec names exists (decision 170). TypeScript checks the same things while you
 * type; this check is for specs edited at runtime, which arrive as JSON.
 */
export function defineApp<
  C extends AnyCatalog,
  const State extends Record<string, StateDeclaration<C>> = Record<never, never>,
  const Resources extends Record<string, ResourceSpec<C, StateNames<State>>> = Record<never, never>,
  const Pages extends Record<string, PageSpec<C, StateNames<State>>> = Record<never, never>,
>(
  catalog: C,
  spec: {
    title: string;
    state?: State;
    resources?: Resources;
    pages?: Pages;
    nav: readonly NoInfer<Extract<keyof Resources | keyof Pages, string>>[];
  },
): App {
  const problems: string[] = [];
  const state = (spec.state ?? {}) as Record<string, StateDeclaration<C>>;
  const routes: Route[] = [];
  const entities = catalog.entities;
  const fieldsOf = (entity: string) => Object.keys(entities[entity]?.fields.shape ?? {});

  const checkEntity = (where: string, entity: string) => {
    if (!(entity in entities)) problems.push(`${where}: no entity named "${entity}".`);
    return entity in entities;
  };
  const checkFields = (where: string, entity: string, fields: readonly string[]) => {
    const known = fieldsOf(entity);
    for (const field of fields) {
      if (!known.includes(field)) problems.push(`${where}: "${entity}" has no field "${field}".`);
    }
  };
  const checkBindings = (where: string, values: object | undefined) => {
    for (const [field, value] of Object.entries(values ?? {})) {
      if (value && typeof value === 'object' && '$state' in value && !(value.$state in state)) {
        problems.push(`${where}.${field}: no state named "${String(value.$state)}".`);
      }
    }
  };

  const checkView = (where: string, view: View<AnyCatalog, string>) => {
    if ('dashboard' in view) return;
    if ('block' in view) {
      const block = catalog.blocks?.[view.block];
      if (!block) problems.push(`${where}: no block named "${view.block}".`);
      const parsed = block?.props.safeParse(view.props);
      for (const issue of parsed?.error?.issues ?? []) {
        problems.push(`${where}.props.${issue.path.join('.')}: ${issue.message}`);
      }
      return;
    }
    if ('list' in view) {
      if (!checkEntity(where, view.list)) return;
      checkFields(`${where}.columns`, view.list, view.columns);
      checkFields(`${where}.where`, view.list, Object.keys(view.where ?? {}));
      checkFields(
        `${where}.sort`,
        view.list,
        (view.sort ?? []).map((key) => key.replace(/^-/, '')),
      );
      checkBindings(`${where}.where`, view.where);
    } else if ('detail' in view) {
      if (!checkEntity(where, view.detail)) return;
      checkFields(`${where}.fields`, view.detail, view.fields);
      for (const name of view.actions ?? []) {
        const action = catalog.actions?.[name];
        if (!action) problems.push(`${where}.actions: no action named "${name}".`);
        else if (action.entity !== entities[view.detail]) {
          problems.push(`${where}.actions: "${name}" isn't an action on "${view.detail}".`);
        }
      }
      view.related?.forEach((related, index) => {
        const at = `${where}.related[${index}]`;
        if (!checkEntity(at, related.entity)) return;
        checkFields(at, related.entity, [related.by, ...related.columns]);
      });
    } else if (checkEntity(where, view.form)) {
      checkFields(`${where}.fields`, view.form, view.fields);
    }
  };

  for (const [name, entity] of Object.entries(entities)) {
    for (const field of Object.keys(entity.fields.shape)) {
      const ref = fieldInfo(entity.fields, field).ref;
      if (ref && !(ref in entities)) {
        problems.push(`entities.${name}.${field}: refers to "${ref}", which isn't an entity.`);
      }
    }
  }
  const entityName = (entity: unknown) =>
    Object.keys(entities).find((name) => entities[name] === entity);
  for (const [name, action] of Object.entries(catalog.actions ?? {})) {
    for (const entity of [action.entity, ...(action.changes ?? [])]) {
      if (!entityName(entity)) {
        problems.push(`actions.${name}: names an entity that isn't in the catalog.`);
      }
    }
  }
  for (const [name, declaration] of Object.entries(state)) {
    if (declaration.type === 'record') checkEntity(`state.${name}`, declaration.entity);
  }

  const navTargets = new Map<string, { path: string; title: string }>();
  for (const [name, resource] of Object.entries(spec.resources ?? {}) as [
    string,
    ResourceSpec<AnyCatalog, string>,
  ][]) {
    const where = `resources.${name}`;
    if (!checkEntity(where, resource.entity)) continue;
    const entity = entities[resource.entity]!;
    const base = resource.path ?? `/${entity.plural.toLowerCase().replace(/\s+/g, '-')}`;
    const list = { list: resource.entity, ...resource.list };
    const detail = { detail: resource.entity, ...resource.detail };
    routes.push(
      { name: `${name}.list`, path: base, title: entity.plural, view: list },
      { name: `${name}.detail`, path: `${base}/:id`, title: entity.name, view: detail },
    );
    checkView(`${where}.list`, list);
    checkView(`${where}.detail`, detail);
    if (resource.form) {
      const form = { form: resource.entity, ...resource.form };
      routes.push(
        { name: `${name}.new`, path: `${base}/new`, title: `New ${entity.name}`, view: form },
        {
          name: `${name}.edit`,
          path: `${base}/:id/edit`,
          title: `Edit ${entity.name}`,
          view: form,
        },
      );
      checkView(`${where}.form`, form);
    }
    navTargets.set(name, { path: base, title: entity.plural });
  }

  for (const [name, page] of Object.entries(spec.pages ?? {}) as [
    string,
    PageSpec<AnyCatalog, string>,
  ][]) {
    checkView(`pages.${name}.view`, page.view);
    routes.push({ name, path: page.path, title: page.title, view: page.view });
    if (navTargets.has(name)) problems.push(`pages.${name}: a resource has the same name.`);
    navTargets.set(name, { path: page.path, title: page.title });
  }

  const paths = new Set<string>();
  for (const route of routes) {
    if (!route.path.startsWith('/')) problems.push(`${route.name}: path must start with "/".`);
    if (paths.has(route.path)) problems.push(`${route.name}: path "${route.path}" is used twice.`);
    paths.add(route.path);
  }

  const nav = spec.nav.flatMap((name) => {
    const target = navTargets.get(name);
    if (!target) problems.push(`nav: no page or resource named "${name}".`);
    return target ? [{ name, ...target }] : [];
  });

  if (problems.length > 0) throw new AppSpecError(problems);
  // The spec is checked by now, so the app's own type no longer needs the catalog's: an App of
  // any catalog goes to the same AppProvider.
  return {
    catalog: catalog as AnyCatalog,
    title: spec.title,
    state: state as App['state'],
    routes,
    nav,
  };
}
