import type { Condition, Field, GroupField } from 'payload'
import {
  BlockquoteFeature,
  BoldFeature,
  FixedToolbarFeature,
  HeadingFeature,
  InlineToolbarFeature,
  ItalicFeature,
  LinkFeature,
  OrderedListFeature,
  ParagraphFeature,
  UnderlineFeature,
  UnorderedListFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical'

import { logosField } from './brands'
import { siteIconOptions } from './icons'
import { labelledLink } from './link'
import { rowLabel } from './row-label'
import { imagesOnly } from '@/lib/media'

/** H1 comes from the page heading, so rich text offers H2–H4 only. */
export const websiteEditor = lexicalEditor({
  features: () => [
    ParagraphFeature(),
    HeadingFeature({ enabledHeadingSizes: ['h2', 'h3', 'h4'] }),
    BoldFeature(),
    ItalicFeature(),
    UnderlineFeature(),
    OrderedListFeature(),
    UnorderedListFeature(),
    BlockquoteFeature(),
    LinkFeature({ enabledCollections: [] }),
    FixedToolbarFeature(),
    InlineToolbarFeature(),
  ],
})

const when = (...types: string[]) => (_: unknown, sibling: Record<string, unknown> | undefined) =>
  types.includes(sibling?.type as string)

type StepsLayout = 'timeline' | 'detailed' | 'flow'

/**
 * For a field inside a step: shown when the step's content item uses one of `layouts`. The item
 * sits three path segments up (…content, item, 'steps', step, field).
 */
const inStepsLayout =
  (...layouts: StepsLayout[]): Condition =>
  (data, _sibling, { path }) => {
    const item = path
      .slice(0, -3)
      .reduce<unknown>((value, key) => (value as Record<string | number, unknown> | undefined)?.[key], data)
    const layout = ((item as { stepsLayout?: unknown } | undefined)?.stepsLayout ?? 'timeline') as StepsLayout
    return layouts.includes(layout)
  }


/** Extra texts of a step: field name, admin label, help text, the layouts that show it. */
const stepDetails = [
  ['yourPart', 'Your part', 'What the customer does in this step.', ['detailed']],
  ['ourPart', 'Our part', 'What we do in this step.', ['detailed']],
  ['result', 'Result', 'What the customer has after this step.', ['detailed']],
] as const

const contentTypes = [
  { label: 'Rich text', value: 'text' },
  { label: 'Image', value: 'image' },
  { label: 'Cards', value: 'cards' },
  { label: 'Timeline (steps)', value: 'steps' },
  { label: 'Key facts', value: 'facts' },
  { label: 'FAQ', value: 'faq' },
  { label: 'Testimonials', value: 'testimonials' },
  { label: 'Who we help (use cases)', value: 'useCases' },
  { label: 'Package and price', value: 'offer' },
  { label: 'Pricing table', value: 'pricing' },
  { label: 'Comparison table', value: 'comparison' },
  { label: 'Service cards', value: 'services' },
  { label: 'Buttons', value: 'buttons' },
]

function contentFields(): Field[] {
  return [
    {
      name: 'type',
      label: 'Content type',
      type: 'select',
      required: true,
      defaultValue: 'text',
      options: contentTypes,
    },
    // The rich text editor is a custom component; the wrapping row hides it in the editor
    // while the inner condition keeps validation for the active type only.
    {
      type: 'row',
      admin: { condition: when('text') },
      fields: [
        { name: 'text', type: 'richText', editor: websiteEditor, required: true, admin: { condition: when('text') } },
      ],
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      filterOptions: imagesOnly,
      required: true,
      admin: { condition: when('image') },
    },
    {
      name: 'imageFit',
      type: 'select',
      defaultValue: 'natural',
      options: [
        { label: 'Original proportions', value: 'natural' },
        { label: 'Landscape crop (4:3)', value: 'landscape' },
        { label: 'Square crop', value: 'square' },
      ],
      admin: { condition: when('image') },
    },
    {
      name: 'caption',
      type: 'text',
      maxLength: 300,
      admin: { condition: when('image') },
    },
    {
      name: 'cards',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 9,
      labels: { singular: 'Card', plural: 'Cards' },
      admin: {
        condition: when('cards'),
        description: 'Short highlights such as benefits or process steps.',
        components: { RowLabel: rowLabel(['title'], 'Card') },
      },
      fields: [
        { name: 'title', type: 'text', required: true, maxLength: 100 },
        {
          name: 'text',
          type: 'textarea',
          maxLength: 400,
          admin: { description: 'Wrap key words in **double asterisks** to show them bold.' },
        },
        {
          name: 'icon',
          type: 'select',
          options: siteIconOptions,
          admin: {
            description: 'Optional. Shown above the title; numbered cards show the number instead.',
          },
        },
        {
          name: 'tag',
          type: 'text',
          maxLength: 40,
          admin: {
            description:
              'Optional short proof, for example "Servers in Germany". Standard cards show it at the bottom, highlight cards as a badge at the top.',
          },
        },
        logosField,
      ],
    },
    {
      name: 'numbered',
      label: 'Number the cards (for steps)',
      type: 'checkbox',
      defaultValue: false,
      admin: { condition: when('cards') },
    },
    {
      name: 'cardStyle',
      label: 'Card style',
      type: 'select',
      defaultValue: 'standard',
      options: [
        { label: 'Standard', value: 'standard' },
        { label: 'Highlight (key selling points)', value: 'highlight' },
        { label: 'Open (no cards, columns with thin dividers)', value: 'open' },
      ],
      admin: {
        condition: when('cards'),
        description:
          'Highlight shows larger cards with a filled icon, a bigger title and the tag as a badge at the top. Use it once per page, for your most important points. Open drops the cards: icon, title and one short line in columns divided by thin lines; the tag shows as a small sage label above the title.',
      },
    },
    {
      name: 'steps',
      type: 'array',
      required: true,
      minRows: 2,
      maxRows: 8,
      labels: { singular: 'Step', plural: 'Steps' },
      admin: {
        condition: when('steps'),
        description: 'Process steps in order, shown as a connected timeline.',
        components: { RowLabel: rowLabel(['title'], 'Step') },
      },
      fields: [
        { name: 'title', type: 'text', required: true, maxLength: 80 },
        {
          name: 'text',
          type: 'textarea',
          maxLength: 300,
          admin: { description: 'Wrap key words in **double asterisks** to show them bold.' },
        },
        {
          name: 'note',
          type: 'text',
          maxLength: 40,
          admin: {
            description:
              'Optional short label next to the step, for example "online". The numbered flow shows it as a small line under the text.',
          },
        },
        {
          name: 'icon',
          type: 'select',
          options: siteIconOptions,
          admin: { description: 'Optional. Shown in the step circle.' },
        },
        // The numbered flow focuses on the steps themselves, so it shows no logos.
        { ...logosField, admin: { ...logosField.admin, condition: inStepsLayout('timeline', 'detailed') } },
        ...stepDetails.map(
          ([name, label, description, layouts]): Field => ({
            name,
            label,
            type: 'textarea',
            maxLength: 220,
            admin: {
              condition: inStepsLayout(...layouts),
              description: `${description} Wrap key words in **double asterisks** to show them bold.`,
            },
          }),
        ),
      ],
    },
    {
      name: 'stepsLayout',
      label: 'Show steps as',
      type: 'select',
      defaultValue: 'timeline',
      options: [
        { label: 'Connected timeline', value: 'timeline' },
        { label: 'Detailed steps (your part, our part, result)', value: 'detailed' },
        { label: 'Numbered flow (large numbers, no cards)', value: 'flow' },
      ],
      admin: {
        condition: when('steps'),
        description:
          'Detailed steps show each step as a card with what the customer does, what we do and what they have afterwards, with a step overview on wide screens. The numbered flow shows 3–5 steps side by side as large numbers with a title and one short line, joined by a line that draws as visitors scroll; meant for the home page. Keep each step to one sentence.',
      },
    },
    {
      name: 'facts',
      type: 'array',
      required: true,
      minRows: 2,
      maxRows: 4,
      labels: { singular: 'Fact', plural: 'Facts' },
      admin: {
        condition: when('facts'),
        description:
          'A row of short values with a label, for example "DE · EN" and "Two languages". Use real facts only.',
        components: { RowLabel: rowLabel(['value', 'label'], 'Fact') },
      },
      fields: [
        { name: 'value', type: 'text', required: true, maxLength: 24 },
        { name: 'label', type: 'text', required: true, maxLength: 80 },
      ],
    },
    {
      name: 'testimonials',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 9,
      labels: { singular: 'Testimonial', plural: 'Testimonials' },
      admin: {
        condition: when('testimonials'),
        description:
          'Real feedback from real customers only, published with their permission. Invented or paid reviews are not allowed.',
        components: { RowLabel: rowLabel(['name'], 'Testimonial') },
      },
      fields: [
        { name: 'quote', type: 'textarea', required: true, maxLength: 500 },
        {
          type: 'row',
          fields: [
            { name: 'name', type: 'text', required: true, maxLength: 80, admin: { width: '50%' } },
            {
              name: 'role',
              label: 'Role or business',
              type: 'text',
              maxLength: 100,
              admin: { width: '50%', description: 'For example "Owner, Café am Rhein, Köln".' },
            },
          ],
        },
        {
          name: 'photo',
          type: 'upload',
          relationTo: 'media',
          filterOptions: imagesOnly,
          admin: { description: 'Optional. Without a photo, the initials are shown.' },
        },
      ],
    },
    {
      name: 'useCases',
      label: 'Use cases',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 8,
      labels: { singular: 'Use case', plural: 'Use cases' },
      admin: {
        condition: when('useCases'),
        description:
          'One card per kind of business: a typical problem and what we build for it, with a link to the matching service.',
        components: { RowLabel: rowLabel(['title'], 'Use case') },
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'title',
              label: 'Business type',
              type: 'text',
              required: true,
              maxLength: 60,
              admin: { width: '50%' },
            },
            { name: 'icon', type: 'select', options: siteIconOptions, admin: { width: '50%' } },
          ],
        },
        {
          name: 'problem',
          label: 'Typical problem',
          type: 'textarea',
          maxLength: 200,
          admin: { description: 'Shown on cards only; the highlighted list leaves it out.' },
        },
        {
          name: 'solution',
          label: 'What we build',
          type: 'textarea',
          required: true,
          maxLength: 240,
          admin: { description: 'Wrap key words in **double asterisks** to show them bold.' },
        },
        {
          name: 'service',
          label: 'Matching service',
          type: 'relationship',
          relationTo: 'services',
          admin: { description: 'Optional. Links the card to this service page.' },
        },
        logosField,
      ],
    },
    {
      name: 'useCasesLayout',
      label: 'Show use cases as',
      type: 'select',
      defaultValue: 'cards',
      options: [
        { label: 'Cards (problem and solution)', value: 'cards' },
        { label: 'Highlighted list (large names, no cards)', value: 'list' },
      ],
      admin: {
        condition: when('useCases'),
        description:
          'The highlighted list shows each business as a large row with one line of what we build and an arrow to its service; no problem text and no logos. Keep "What we build" to one short sentence.',
      },
    },
    {
      name: 'offerService',
      label: 'Service',
      type: 'relationship',
      relationTo: 'services',
      required: true,
      admin: {
        condition: when('offer'),
        description:
          "Shows the live base price, included points, delivery time and extras from this service's Ordering tab, with its order button. While online ordering is closed, a contact button replaces it.",
      },
    },
    {
      name: 'offerLayout',
      label: 'Show',
      type: 'select',
      defaultValue: 'extras',
      options: [
        { label: 'Package with extras', value: 'extras' },
        { label: 'Package only', value: 'package' },
        { label: 'Price and button only', value: 'compact' },
      ],
      admin: { condition: when('offer') },
    },
    {
      name: 'pricingServices',
      label: 'Services',
      type: 'relationship',
      relationTo: 'services',
      hasMany: true,
      admin: {
        condition: when('pricing'),
        description:
          'Optional. Leave empty to list every service that can be ordered online (while ordering is open) or has "price on request". Prices, included points, extras and delivery times come live from each service\'s Ordering tab. One orderable service is shown as a large featured card.',
      },
    },
    {
      name: 'pricingCards',
      label: 'Extra cards',
      type: 'array',
      maxRows: 3,
      labels: { singular: 'Card', plural: 'Cards' },
      admin: {
        condition: when('pricing'),
        description:
          'Optional cards below the packages, for offers without an online price, such as maintenance or custom projects.',
        components: { RowLabel: rowLabel(['title'], 'Card') },
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'title', type: 'text', required: true, maxLength: 60, admin: { width: '50%' } },
            {
              name: 'price',
              label: 'Price text',
              type: 'text',
              required: true,
              maxLength: 40,
              admin: { width: '50%', description: 'For example "Price on request" or "Monthly, by agreement".' },
            },
          ],
        },
        {
          name: 'text',
          type: 'textarea',
          maxLength: 300,
          admin: { description: 'Wrap key words in **double asterisks** to show them bold.' },
        },
        {
          name: 'features',
          type: 'array',
          maxRows: 6,
          labels: { singular: 'Point', plural: 'Points' },
          admin: { components: { RowLabel: rowLabel(['text'], 'Point') } },
          fields: [{ name: 'text', type: 'text', required: true, maxLength: 100 }],
        },
        { name: 'button', type: 'group', fields: labelledLink({ maxLength: 40 }) },
      ],
    },
    {
      name: 'tableColumns',
      label: 'Columns',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 4,
      labels: { singular: 'Column', plural: 'Columns' },
      admin: {
        condition: when('comparison'),
        description: 'The options you compare, for example "Without maintenance" and "With maintenance plan".',
        components: { RowLabel: rowLabel(['label'], 'Column') },
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'label', type: 'text', required: true, maxLength: 60, admin: { width: '60%' } },
            {
              name: 'highlight',
              label: 'Mark as recommended',
              type: 'checkbox',
              defaultValue: false,
              admin: { width: '40%' },
            },
          ],
        },
      ],
    },
    {
      name: 'tableRows',
      label: 'Rows',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 15,
      labels: { singular: 'Row', plural: 'Rows' },
      admin: {
        condition: when('comparison'),
        description: 'One row per feature, with one cell per column in the same order.',
        components: { RowLabel: rowLabel(['label'], 'Row') },
      },
      fields: [
        { name: 'label', type: 'text', required: true, maxLength: 100 },
        {
          name: 'cells',
          type: 'array',
          maxRows: 4,
          labels: { singular: 'Cell', plural: 'Cells' },
          admin: { components: { RowLabel: rowLabel(['text', 'value'], 'Cell') } },
          fields: [
            {
              type: 'row',
              fields: [
                {
                  name: 'value',
                  label: 'Show',
                  type: 'select',
                  required: true,
                  defaultValue: 'text',
                  options: [
                    { label: 'Text', value: 'text' },
                    { label: 'Included (check mark)', value: 'yes' },
                    { label: 'Not included (dash)', value: 'no' },
                  ],
                  admin: { width: '40%' },
                },
                {
                  name: 'text',
                  type: 'text',
                  maxLength: 60,
                  admin: {
                    width: '60%',
                    condition: (_: unknown, sibling: Record<string, unknown> | undefined) => sibling?.value === 'text',
                  },
                },
              ],
            },
          ],
        },
      ],
    },
    {
      name: 'faq',
      label: 'Questions and answers',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 20,
      labels: { singular: 'Question', plural: 'Questions' },
      admin: {
        condition: when('faq'),
        description: 'Shown as expandable questions and published as FAQ data for search engines.',
        components: { RowLabel: rowLabel(['question'], 'Question') },
      },
      fields: [
        { name: 'question', type: 'text', required: true, maxLength: 200 },
        { name: 'answer', type: 'richText', editor: websiteEditor, required: true },
      ],
    },
    {
      name: 'services',
      label: 'Service pages',
      type: 'relationship',
      relationTo: 'services',
      hasMany: true,
      admin: {
        condition: when('services'),
        description: 'Choose and drag to order. Leave empty to show all published services in their sort order.',
      },
    },
    {
      name: 'showServicePrices',
      label: 'Show live package prices and actions',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        condition: when('services'),
        description: 'Read price and delivery from each published service’s Ordering tab.',
      },
    },
    {
      name: 'buttons',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 3,
      labels: { singular: 'Button', plural: 'Buttons' },
      admin: {
        condition: when('buttons'),
        components: { RowLabel: rowLabel(['label'], 'Button') },
      },
      fields: labelledLink({
        maxLength: 40,
        extra: [
          {
            name: 'appearance',
            type: 'select',
            defaultValue: 'primary',
            options: [
              { label: 'Primary', value: 'primary' },
              { label: 'Secondary', value: 'secondary' },
            ],
          },
        ],
      }),
    },
  ]
}

export function columnField(name: string, label: string): GroupField {
  return {
    name,
    label,
    type: 'group',
    fields: [
      {
        name: 'content',
        type: 'array',
        label: 'Content items',
        interfaceName: 'ContentItem',
        maxRows: 12,
        labels: { singular: 'Content item', plural: 'Content items' },
        admin: {
          initCollapsed: true,
          components: {
            RowLabel: rowLabel(['type'], 'Content item', {
              options: Object.fromEntries(contentTypes.map(({ value, label }) => [value, label])),
            }),
          },
        },
        fields: contentFields(),
      },
    ],
  }
}
