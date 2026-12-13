// The whole CRM. Everything a person needs to review is here: the pages, what each one shows,
// and the state they share. The records it names are defined in entities.ts.
import { defineApp } from '@tileloom/app';
import { catalog } from './entities';

export const crm = defineApp(catalog, {
  title: 'Acme CRM',

  // Shared across pages and kept in the URL, so a link opens the same view.
  state: {
    owner: { type: 'record', entity: 'user', label: 'Owner', scope: 'app', url: true },
    stage: {
      type: 'select',
      label: 'Stage',
      scope: 'page',
      url: true,
      options: [
        { value: 'Lead', label: 'Lead' },
        { value: 'Qualified', label: 'Qualified' },
        { value: 'Proposal', label: 'Proposal' },
        { value: 'Won', label: 'Won' },
        { value: 'Lost', label: 'Lost' },
      ],
    },
  },

  resources: {
    deals: {
      entity: 'deal',
      list: {
        columns: ['name', 'companyId', 'stage', 'amount', 'ownerId', 'closeDate'],
        where: { ownerId: { $state: 'owner' }, stage: { $state: 'stage' } },
        sort: ['-amount'],
        search: true,
      },
      detail: {
        fields: ['name', 'companyId', 'stage', 'amount', 'ownerId', 'closeDate'],
        related: [
          { entity: 'activity', by: 'dealId', columns: ['at', 'kind', 'summary'], sort: ['-at'] },
        ],
        actions: ['markWon'],
      },
      form: { fields: ['name', 'companyId', 'stage', 'amount', 'ownerId', 'closeDate'] },
    },
    companies: {
      entity: 'company',
      list: { columns: ['name', 'domain', 'industry', 'ownerId'], sort: ['name'], search: true },
      detail: {
        fields: ['name', 'domain', 'industry', 'ownerId'],
        related: [
          { entity: 'contact', by: 'companyId', columns: ['name', 'title', 'email'] },
          { entity: 'deal', by: 'companyId', columns: ['name', 'stage', 'amount'] },
        ],
      },
      form: { fields: ['name', 'domain', 'industry', 'ownerId'] },
    },
    contacts: {
      entity: 'contact',
      list: {
        columns: ['name', 'title', 'email', 'companyId', 'ownerId'],
        where: { ownerId: { $state: 'owner' } },
        sort: ['name'],
        search: true,
      },
      detail: { fields: ['name', 'title', 'email', 'companyId', 'ownerId'] },
      form: { fields: ['name', 'title', 'email', 'companyId', 'ownerId'] },
    },
  },

  pages: {
    pipeline: { path: '/', title: 'Pipeline', view: { dashboard: 'pipeline', editable: true } },
  },

  nav: ['pipeline', 'deals', 'contacts', 'companies'],
});
