import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { catalogExtras, catalogServiceSlugs } from '../../scripts/seed/service-extras'

const definitions = catalogServiceSlugs.flatMap((slug) => {
  const de = catalogExtras(slug, 'de')
  const en = catalogExtras(slug, 'en')
  return (['language', 'theme'] as const).map((kind, index) => ({
    slug,
    kind,
    position: index + 1,
    icon: de[kind].icon,
    price: de[kind].price,
    days: de[kind].days,
    copy: [
      { locale: 'de', ...de[kind] },
      { locale: 'en', ...en[kind] },
    ],
  }))
})

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Add rows to the public offer and the latest version independently. Pending drafts stay private.
  for (const versioned of [false, true]) {
    const services = sql.identifier(versioned ? '_services_v' : 'services')
    const table = versioned ? '_services_v_version_ordering_extras' : 'services_ordering_extras'
    const extras = sql.identifier(table)
    const locales = sql.identifier(`${table}_locales`)
    const icon = sql.identifier(`enum_${table}_icon`)
    const slug = sql.identifier(versioned ? 'version_slug' : 'slug')
    const rowKey = sql.identifier(versioned ? '_uuid' : 'id')
    const serviceId = sql.identifier(versioned ? 'parent_id' : 'id')
    const latest = versioned ? sql`AND service.latest` : sql``

    await db.execute(sql`
      WITH definitions AS (
        SELECT * FROM jsonb_to_recordset(${JSON.stringify(definitions)}::jsonb) AS definition(
          slug text, kind text, position integer, icon text, price integer, days integer, copy jsonb
        )
      ), missing AS (
        SELECT service.id AS parent_id, definition.*,
          left(md5('catalog-extra-' || service.${serviceId} || '-' || definition.kind), 24) AS row_id,
          coalesce(tail.last_position, 0) + definition.position AS sort_order
        FROM ${services} service
        JOIN definitions definition ON definition.slug = service.${slug} ${latest}
        LEFT JOIN LATERAL (
          SELECT max(_order) AS last_position
          FROM ${extras} extra WHERE extra._parent_id = service.id
        ) tail ON true
        WHERE NOT EXISTS (
          SELECT 1 FROM ${extras} extra
          LEFT JOIN ${locales} local ON local._parent_id = extra.id
          WHERE extra._parent_id = service.id AND (
            extra.${rowKey} = left(md5('catalog-extra-' || service.${serviceId} || '-' || definition.kind), 24) OR
            (definition.kind = 'language' AND (
              extra.icon = 'language'
              OR local.title ~* '(zweite sprache|weitere sprache|mehrsprach|zweisprach|second language|extra language|additional language|multiple languages|bilingual)'
            )) OR
            (definition.kind = 'theme'
              AND local.title ~* '(dark mode|dark theme|light and dark|light & dark|theme switch|hell.*dunkel|dunkelmodus|farbmodus)')
          )
        )
      ), inserted AS (
        INSERT INTO ${extras} (_order, _parent_id, ${rowKey}, icon, price, days, active)
        SELECT sort_order, parent_id, row_id, icon::${icon}, price, days, true FROM missing
        RETURNING id, _parent_id, ${rowKey} AS row_id
      )
      INSERT INTO ${locales} (_parent_id, _locale, title, summary, description)
      SELECT inserted.id, copy.locale::"_locales", copy.title, copy.summary, copy.description
      FROM inserted JOIN missing ON missing.parent_id = inserted._parent_id AND missing.row_id = inserted.row_id
      CROSS JOIN LATERAL jsonb_to_recordset(missing.copy) AS copy(locale text, title text, summary text, description text);
    `)
  }
}

export async function down(): Promise<void> {
  // Retain orderable extras because orders and saved configurations can already reference their IDs.
}
