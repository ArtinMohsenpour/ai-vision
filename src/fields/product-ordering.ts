import type { Field, Tab, TextFieldSingleValidation } from 'payload'

import { moneyField } from './money'
import { rowLabel } from './row-label'

export const MAX_TRIAL_MONTHS = 12

const ordersOnline = (sibling: Record<string, unknown> | undefined) => sibling?.mode === 'order'
const whenOrdering = { condition: (_: unknown, sibling: Record<string, unknown>) => ordersOnline(sibling) }

// Package texts are required in German only; English falls back to German.
const requiredInGerman: TextFieldSingleValidation = (value, { req }) => {
  if (typeof value === 'string' && value.length > 60) return 'Use 60 characters or fewer.'
  if (req?.locale && req.locale !== 'de') return true
  return typeof value === 'string' && value.trim() ? true : 'Enter a name for this package.'
}

const packageFields: Field[] = [
  {
    type: 'row',
    fields: [
      {
        name: 'name',
        type: 'text',
        localized: true,
        validate: requiredInGerman,
        admin: { width: '50%', description: 'For example "Up to 20 frames".' },
      },
      {
        name: 'billing',
        label: 'Payment',
        type: 'select',
        required: true,
        defaultValue: 'monthly',
        options: [
          { label: 'Every month (subscription)', value: 'monthly' },
          { label: 'Once', value: 'once' },
        ],
        admin: { width: '50%' },
      },
    ],
  },
  {
    type: 'row',
    fields: [
      moneyField('price', {
        label: 'Price (net)',
        description: 'Per month for a subscription, otherwise once. Changes apply to new orders only.',
      }),
      {
        name: 'days',
        label: 'Ready in (working days)',
        type: 'number',
        min: 0,
        max: 365,
        defaultValue: 7,
        admin: {
          description: 'Shown on the order.',
          condition: (_, sibling) => sibling?.billing === 'once',
        },
      },
    ],
  },
  {
    name: 'description',
    type: 'text',
    localized: true,
    maxLength: 140,
    admin: { description: 'Optional. One short line about who this package suits.' },
  },
  {
    name: 'includes',
    label: 'Included',
    type: 'array',
    localized: true,
    maxRows: 8,
    labels: { singular: 'Point', plural: 'Points' },
    admin: { components: { RowLabel: rowLabel(['text'], 'Point') } },
    fields: [{ name: 'text', type: 'text', required: true, maxLength: 100 }],
  },
  {
    type: 'row',
    fields: [
      {
        name: 'highlighted',
        label: 'Mark as recommended',
        type: 'checkbox',
        defaultValue: false,
        admin: { width: '50%' },
      },
      {
        name: 'active',
        type: 'checkbox',
        defaultValue: true,
        admin: { width: '50%', description: 'Switch off to stop new orders. Running ones continue.' },
      },
    ],
  },
]

/** Packages of a product: what it costs, how it is paid, and the free trial. */
export const productOrderingTab: Tab = {
  label: 'Ordering',
  description:
    'Customers log in, choose a package and pay through Stripe. Online ordering as a whole is opened in Shop settings.',
  fields: [
    {
      name: 'ordering',
      label: false,
      type: 'group',
      fields: [
        {
          name: 'mode',
          label: 'Ordering',
          type: 'radio',
          defaultValue: 'off',
          options: [
            { label: 'On request only', value: 'off' },
            { label: 'Order online', value: 'order' },
          ],
          admin: { layout: 'horizontal' },
        },
        {
          name: 'packages',
          type: 'array',
          maxRows: 6,
          labels: { singular: 'Package', plural: 'Packages' },
          validate: (value, { siblingData }) =>
            !ordersOnline(siblingData as Record<string, unknown>) ||
            (Array.isArray(value) && value.length > 0) ||
            'Add at least one package, or choose "On request only".',
          admin: {
            ...whenOrdering,
            description: 'Drag to reorder. Prices are net; VAT follows Shop settings.',
            components: { RowLabel: rowLabel(['name'], 'Package') },
          },
          fields: packageFields,
        },
        {
          name: 'contactNote',
          label: 'Note for larger needs',
          type: 'text',
          localized: true,
          maxLength: 140,
          admin: {
            ...whenOrdering,
            description:
              'Optional line below the packages with a link to the contact form, for example "More than 1,000 frames? Write to us."',
          },
        },
        {
          type: 'collapsible',
          label: 'Free trial (subscriptions only)',
          admin: whenOrdering,
          fields: [
            {
              name: 'trialMonths',
              label: 'Free months',
              type: 'number',
              min: 0,
              max: MAX_TRIAL_MONTHS,
              defaultValue: 0,
              validate: (value: number | number[] | null | undefined) =>
                value === null ||
                value === undefined ||
                (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_TRIAL_MONTHS) ||
                `Enter a whole number from 0 to ${MAX_TRIAL_MONTHS}.`,
              admin: {
                description:
                  'Each customer gets them once per product. Give single customers more with a code under Sales & billing → Free-month codes.',
              },
            },
            {
              name: 'needsSetup',
              label: 'We set it up first',
              type: 'checkbox',
              defaultValue: false,
              admin: {
                description:
                  'The free months start again when you press "Ready" on the subscription. Until then the trial extends itself, so nobody pays before it works.',
                condition: (_, sibling) => Number(sibling?.trialMonths) > 0,
              },
            },
          ],
        },
        {
          name: 'nextSteps',
          label: 'What happens after the order',
          type: 'textarea',
          localized: true,
          maxLength: 500,
          admin: {
            ...whenOrdering,
            description:
              'Shown on the order page, in the customer account and in the confirmation email. Say what you need from the customer.',
          },
        },
      ],
    },
  ],
}
