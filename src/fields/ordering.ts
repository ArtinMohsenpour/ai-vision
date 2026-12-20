import type { Field, NumberField, Tab, TextFieldSingleValidation } from 'payload'

import { moneyField } from './money'
import { rowLabel } from './row-label'

export const EXTRA_ICONS = [
  'cms',
  'portal',
  'chatbot',
  'payment',
  'seo',
  'language',
  'design',
  'analytics',
  'automation',
  'generic',
] as const
export type ExtraIcon = (typeof EXTRA_ICONS)[number]

const offersMaintenance = (_: unknown, sibling: Record<string, unknown>) =>
  sibling?.mode === 'order' || sibling?.mode === 'quote'

/**
 * Monthly maintenance (net, cents), all optional:
 * - Maintenance: the starting price, shown as "from" on the package; chosen extras can add
 *   their "Maintenance add-on".
 * - Maintenance Plus: one price that covers every extra, with free hours of changes a month.
 * Customers pick a plan on the order page; it is saved on the order and billed after launch.
 */
function maintenanceFields(): Field {
  const basic = moneyField('maintenancePrice', {
    label: 'Maintenance from (net, per month)',
    required: false,
    description:
      'Basic plan. Shown as "from … a month"; extras with a maintenance add-on raise it. Empty = by arrangement.',
  })
  const plus = moneyField('maintenancePlusPrice', {
    label: 'Offer Maintenance Plus (€200 net per month)',
    required: false,
    description: 'Enter 200 to offer Plus. New project offers use €200 net and cover every extra. Leave empty to hide Plus.',
  })
  return {
    type: 'row',
    admin: { condition: offersMaintenance },
    fields: [
      basic,
      plus,
      {
        name: 'maintenancePlusHours',
        label: 'Free hours a month with Plus',
        type: 'number',
        min: 0,
        max: 40,
        admin: { description: 'Changes up to this many hours a month are included in Plus.' },
      },
    ],
  }
}

const ordersOnline = (data: Record<string, unknown> | undefined) => data?.mode === 'order'
const showWhenOrdering = {
  condition: (_: unknown, sibling: Record<string, unknown>) => ordersOnline(sibling),
}

// Base texts are required in German only; English falls back to German.
const requiredForOrdering =
  (maxLength: number): TextFieldSingleValidation =>
  (value, { siblingData, req }) => {
    if (typeof value === 'string' && value.length > maxLength)
      return `Use ${maxLength} characters or fewer.`
    if (!ordersOnline(siblingData as Record<string, unknown>)) return true
    if (req?.locale && req.locale !== 'de') return true
    return typeof value === 'string' && value.trim()
      ? true
      : 'Required when the service can be ordered online.'
  }

function daysField(
  name: string,
  label: string,
  required: (sibling: Record<string, unknown>) => boolean,
  description: string,
): NumberField {
  return {
    name,
    type: 'number',
    label,
    min: 0,
    max: 365,
    defaultValue: name === 'days' ? 0 : undefined,
    validate: (value: number | number[] | null | undefined, { siblingData }) => {
      if (value === null || value === undefined)
        return required((siblingData ?? {}) as Record<string, unknown>)
          ? 'Enter the working days.'
          : true
      return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 365
        ? true
        : 'Enter whole working days between 0 and 365.'
    },
    admin: { description },
  }
}

/**
 * Answer prices only count for online orders; the quote form shows no prices, so the admin hides
 * them for quote services. `data` is the whole service, so the condition reads its ordering mode.
 */
const pricedAnswers = {
  condition: (data: Record<string, unknown> | undefined) =>
    ordersOnline(data?.ordering as Record<string, unknown> | undefined),
}

/**
 * Questions on the order page ("Your project") and the quote form, asked before the extras. On the
 * order page each answer can add a one-off price and working days (paid at checkout) and/or a
 * recurring price such as hosting (saved on the order and billed after launch, never charged at
 * checkout).
 */
function questionsField(): Field {
  return {
    name: 'questions',
    type: 'array',
    maxRows: 6,
    admin: {
      condition: (_: unknown, sibling: Record<string, unknown>) =>
        sibling?.mode === 'order' || sibling?.mode === 'quote',
      description:
        'Asked first on the order page and the quote form; the customer must answer each one. Drag to reorder. Switch off "Active" to hide a question without deleting it.',
      components: { RowLabel: rowLabel(['question'], 'Question') },
    },
    fields: [
      {
        type: 'row',
        fields: [
          {
            name: 'question',
            type: 'text',
            required: true,
            localized: true,
            maxLength: 120,
            admin: { description: 'For example "Domain and hosting".' },
          },
          { name: 'active', type: 'checkbox', defaultValue: true },
          {
            name: 'isHosting',
            label: 'Hosting and domain billing',
            type: 'checkbox',
            defaultValue: false,
            admin: { description: 'Monthly answers use automatic billing after launch. Annual answers are billed manually. Enter prices on the answers below.' },
          },
        ],
      },
      {
        name: 'help',
        type: 'text',
        localized: true,
        maxLength: 200,
        admin: { description: 'Optional line under the question.' },
      },
      {
        name: 'answers',
        type: 'array',
        // Required: without it Payload accepts an empty list despite minRows.
        required: true,
        minRows: 2,
        maxRows: 6,
        admin: { components: { RowLabel: rowLabel(['label'], 'Answer') } },
        fields: [
          { name: 'label', type: 'text', required: true, localized: true, maxLength: 80 },
          {
            name: 'description',
            type: 'text',
            localized: true,
            maxLength: 200,
            admin: { description: 'Optional line under the answer.' },
          },
          {
            type: 'row',
            admin: pricedAnswers,
            fields: [
              moneyField('price', {
                label: 'One-off price (net)',
                required: false,
                description: 'Paid at checkout. Empty = no extra cost.',
              }),
              daysField('days', 'Extra working days', () => false, 'Added to the delivery time.'),
            ],
          },
          {
            type: 'row',
            admin: pricedAnswers,
            fields: [
              moneyField('recurringPrice', {
                label: 'Recurring price (net)',
                required: false,
                description:
                  'For example hosting. Saved on the order and billed after launch, not charged at checkout.',
              }),
              {
                // Short name: Postgres limits enum names to 63 characters.
                name: 'interval',
                label: 'Billed',
                type: 'select',
                defaultValue: 'month',
                options: [
                  { label: 'per month', value: 'month' },
                  { label: 'per year', value: 'year' },
                ],
              },
            ],
          },
        ],
      },
    ],
  }
}

const includesField = (
  name: string,
  label: string,
  description: string,
  admin: { condition?: (typeof showWhenOrdering)['condition'] } = {},
): Field => ({
  name,
  label,
  type: 'array',
  localized: true,
  maxRows: 8,
  admin: { ...admin, description, components: { RowLabel: rowLabel(['text'], 'Item') } },
  fields: [{ name: 'text', type: 'text', required: true, maxLength: 100 }],
})

/** Ordering settings of a service: base package, deposit and extras (spec §1). */
export const orderingTab: Tab = {
  label: 'Ordering',
  description:
    'Prices and extras for online ordering. Prices are net, in euros. Changes apply to new orders once the service is published; existing orders keep their prices.',
  fields: [
    {
      name: 'ordering',
      type: 'group',
      label: false,
      fields: [
        {
          name: 'mode',
          type: 'select',
          defaultValue: 'off',
          options: [
            { label: 'Not shown on the pricing page', value: 'off' },
            { label: 'Order online', value: 'order' },
            { label: 'Request a quote (link to the contact page)', value: 'quote' },
          ],
        },
        {
          name: 'baseName',
          label: 'Base package name',
          type: 'text',
          localized: true,
          validate: requiredForOrdering(80),
          admin: { ...showWhenOrdering, description: 'For example "Simple website".' },
        },
        {
          name: 'baseDescription',
          label: 'Base package description',
          type: 'textarea',
          localized: true,
          maxLength: 300,
          admin: showWhenOrdering,
        },
        includesField(
          'baseIncludes',
          'Included in every order',
          'Short points, for example "Up to 5 pages".',
          showWhenOrdering,
        ),
        {
          type: 'row',
          admin: showWhenOrdering,
          fields: [
            moneyField('basePrice', {
              label: 'Base price (net)',
              required: ordersOnline,
            }),
            daysField(
              'baseDays',
              'Delivery (working days)',
              ordersOnline,
              'For the base package alone.',
            ),
            {
              name: 'depositPercent',
              label: 'Deposit (%)',
              type: 'number',
              min: 0,
              max: 100,
              admin: {
                description:
                  'Optional. Empty, 0 or 100 means the customer pays everything at checkout.',
              },
            },
          ],
        },
        maintenanceFields(),
        questionsField(),
        {
          name: 'extras',
          type: 'array',
          maxRows: 30,
          admin: {
            ...showWhenOrdering,
            description:
              'Options the customer can add. Drag to reorder. Switch off "Active" to hide one without deleting it.',
            components: { RowLabel: rowLabel(['title'], 'Extra') },
          },
          fields: [
            { name: 'title', type: 'text', required: true, localized: true, maxLength: 60 },
            {
              name: 'summary',
              type: 'text',
              localized: true,
              maxLength: 120,
              admin: { description: 'One line under the title in the list.' },
            },
            {
              type: 'row',
              fields: [
                moneyField('price', { label: 'Price (net)' }),
                daysField('days', 'Extra working days', () => true, 'Added to the delivery time.'),
                moneyField('maintenanceSurcharge', {
                  label: 'Maintenance add-on (per month)',
                  required: false,
                  description:
                    'Optional. Added to the basic maintenance plan when this extra is chosen.',
                }),
                { name: 'active', type: 'checkbox', defaultValue: true },
              ],
            },
            {
              type: 'collapsible',
              label: 'Preview',
              admin: { initCollapsed: true },
              fields: [
                {
                  name: 'description',
                  type: 'textarea',
                  localized: true,
                  maxLength: 500,
                  admin: {
                    description:
                      'Shown in the preview panel when the customer looks at this extra.',
                  },
                },
                includesField('includes', 'What you get', 'Short points shown with check marks.'),
                {
                  name: 'image',
                  label: 'Image or video',
                  type: 'upload',
                  relationTo: 'media',
                  admin: {
                    description:
                      'Optional image, screenshot or short video (MP4/WebM, plays muted in a loop). Without one, the icon is shown.',
                  },
                },
                {
                  name: 'icon',
                  type: 'select',
                  defaultValue: 'generic',
                  options: EXTRA_ICONS.map((value) => ({ label: value, value })),
                },
              ],
            },
          ],
        },
      ],
    },
  ],
}
