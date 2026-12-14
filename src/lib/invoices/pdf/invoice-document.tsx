import { Document, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'

import { FACADE, LANCETS, PORTAL, RHINE, WORDMARK } from '@/components/site/brand-logo'
import { invoiceLabels, type InvoiceLabels } from '../labels'
import type { InvoiceData } from '../types'

/*
 * The invoice layout: A4, white paper, Rheino's olive ink with sage accents. The address sits in
 * the DIN 5008 window (form B: 45 mm from the top, 20 mm from the left).
 */

const MM = 72 / 25.4
const color = {
  ink: '#1d211b',
  olive: '#343b2d',
  sage: '#a6b58b',
  sageDark: '#5f6d47',
  muted: '#6b6f63',
  line: '#e3e6da',
  tint: '#f5f6f0',
}

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Inter',
    fontSize: 9,
    color: color.ink,
    paddingTop: 16 * MM,
    paddingBottom: 34 * MM,
    paddingHorizontal: 20 * MM,
    lineHeight: 1.4,
  },
  accent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    backgroundColor: color.sage,
  },
  // Fixed height, so the address row below starts exactly 45 mm from the top (DIN 5008).
  header: {
    height: 29 * MM,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleBlock: { width: 80 * MM },
  title: {
    fontSize: 20,
    lineHeight: 1.15,
    fontWeight: 600,
    color: color.olive,
    textAlign: 'right',
  },
  number: { marginTop: 3, fontSize: 10, lineHeight: 1.2, color: color.muted, textAlign: 'right' },
  addressRow: { flexDirection: 'row', justifyContent: 'space-between' },
  window: { width: 85 * MM },
  senderLine: {
    fontSize: 6.5,
    color: color.muted,
    paddingBottom: 3,
    marginBottom: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: color.line,
  },
  buyer: { fontSize: 10, lineHeight: 1.45 },
  bold: { fontWeight: 600 },
  meta: {
    width: 72 * MM,
    padding: 10,
    borderRadius: 6,
    backgroundColor: color.tint,
  },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2.5 },
  metaLabel: { color: color.muted, marginRight: 8, flexShrink: 0 },
  metaValue: { flex: 1, textAlign: 'right' },
  body: { marginTop: 12 * MM },
  intro: { marginBottom: 14 },
  table: { borderTopWidth: 1, borderTopColor: color.olive },
  head: {
    flexDirection: 'row',
    paddingVertical: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: color.line,
    color: color.muted,
    fontSize: 7.5,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  row: {
    flexDirection: 'row',
    paddingVertical: 5,
    borderBottomWidth: 0.5,
    borderBottomColor: color.line,
  },
  colPos: { width: 22 },
  colText: { flex: 1, paddingRight: 8 },
  colQty: { width: 110, textAlign: 'right', color: color.muted },
  colAmount: { width: 80, textAlign: 'right' },
  discount: { color: color.sageDark },
  summary: { marginTop: 10, flexDirection: 'row', justifyContent: 'space-between' },
  side: { flex: 1, paddingRight: 24 },
  totals: { width: 230 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2.5 },
  totalLabel: { flex: 1, paddingRight: 10 },
  deductionDetail: { fontSize: 7.5, color: color.muted, marginTop: -1, marginBottom: 2 },
  totalValue: { textAlign: 'right' },
  grand: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: color.olive,
    fontSize: 11,
    fontWeight: 600,
  },
  dueBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 6,
    backgroundColor: color.olive,
    color: '#ffffff',
  },
  dueRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dueSmall: { color: '#d9dec9', fontSize: 8 },
  dueAmount: { fontSize: 13, fontWeight: 600 },
  stamp: {
    marginTop: 2,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.sage,
  },
  stampText: { marginLeft: 5, color: color.sageDark, fontWeight: 600 },
  note: { marginTop: 10, color: color.ink },
  muted: { color: color.muted },
  recurring: {
    marginTop: 14,
    padding: 10,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: color.line,
  },
  smallHeading: {
    fontSize: 7.5,
    color: color.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  footer: {
    position: 'absolute',
    left: 20 * MM,
    right: 20 * MM,
    bottom: 12 * MM,
    paddingTop: 8,
    borderTopWidth: 0.5,
    borderTopColor: color.line,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7,
    color: color.muted,
    lineHeight: 1.45,
  },
  footerCol: { width: '32%' },
  footerHeading: { color: color.olive, fontWeight: 600 },
  pageNumber: {
    position: 'absolute',
    right: 20 * MM,
    bottom: 6 * MM,
    fontSize: 7,
    color: color.muted,
  },
  testBanner: {
    marginTop: 6,
    alignSelf: 'flex-end',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 4,
    backgroundColor: '#f3d9d4',
    color: '#8a2f22',
    fontSize: 8,
    fontWeight: 600,
  },
  watermark: {
    position: 'absolute',
    top: 120 * MM,
    left: 30 * MM,
    fontSize: 110,
    fontWeight: 600,
    color: '#b23a2a',
    opacity: 0.07,
    transform: 'rotate(-30deg)',
  },
})

function Logo() {
  return (
    <Svg viewBox="4 0 220 64" width={44 * MM} height={(44 * MM * 64) / 220}>
      <Path fillRule="evenodd" fill={color.ink} d={`${FACADE} ${LANCETS} ${PORTAL}`} />
      <Path fill={color.sage} d={RHINE} />
      <Path fillRule="evenodd" fill={color.ink} transform="translate(73, 0)" d={WORDMARK} />
    </Svg>
  )
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  )
}

/**
 * The advance invoices a final invoice deducts. With VAT, each shows its net and VAT too
 * (§ 14 (5) UStG: the advance payments and the tax on them are deducted).
 */
export function deductionRows(data: InvoiceData, t: InvoiceLabels) {
  return data.deductions.map((entry) => ({
    key: entry.number,
    label: t.deduction(entry.number, t.day(entry.issuedAt)),
    value: t.negative(entry.amounts.gross),
    detail:
      data.vatRate > 0
        ? `${t.netAmount} ${t.euros(entry.amounts.net)} · ${t.vatAmount} ${data.vatRate} % ${t.euros(entry.amounts.vat)}`
        : null,
  }))
}

function TotalRow({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'discount' | 'muted'
}) {
  const toneStyle = tone === 'discount' ? styles.discount : tone === 'muted' ? styles.muted : {}
  return (
    <View style={[styles.totalRow, toneStyle]}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={styles.totalValue}>{value}</Text>
    </View>
  )
}

function Footer({ data, t }: { data: InvoiceData; t: InvoiceLabels }) {
  const { seller } = data
  return (
    <View style={styles.footer} fixed>
      <View style={styles.footerCol}>
        <Text style={styles.footerHeading}>{seller.legalName}</Text>
        <Text>{seller.street}</Text>
        <Text>
          {seller.postalCode} {seller.city}
        </Text>
        {seller.taxNumber && (
          <Text>
            {t.taxNumber} {seller.taxNumber}
          </Text>
        )}
        {seller.vatId && (
          <Text>
            {t.vatId} {seller.vatId}
          </Text>
        )}
      </View>
      <View style={styles.footerCol}>
        <Text style={styles.footerHeading}>{t.contact}</Text>
        <Text>{seller.email}</Text>
        {seller.phone && <Text>{seller.phone}</Text>}
        {seller.website && <Text>{seller.website}</Text>}
      </View>
      <View style={styles.footerCol}>
        <Text style={styles.footerHeading}>{t.bank}</Text>
        {seller.bankName && <Text>{seller.bankName}</Text>}
        <Text>IBAN {seller.iban.replace(/(.{4})/g, '$1 ').trim()}</Text>
        {seller.bic && <Text>BIC {seller.bic}</Text>}
      </View>
    </View>
  )
}

export function InvoiceDocument({ data }: { data: InvoiceData }) {
  const t = invoiceLabels(data.locale)
  const { seller, buyer } = data
  const linesNet = data.lines.reduce((sum, line) => sum + line.net, 0)
  const taxNote = t.taxNote(data.taxNote, buyer.vatId)
  const partial = data.kind !== 'invoice'
  const showVat = data.vatRate > 0
  return (
    <Document
      title={`${t.title(data.kind)} ${data.number}`}
      author={seller.legalName}
      subject={`${t.title(data.kind)} ${data.number}`}
      creator="Rheino"
      producer="Rheino"
      language={data.locale}
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.accent} fixed />
        {data.testMode && (
          <Text style={styles.watermark} fixed>
            TEST
          </Text>
        )}

        <View style={styles.header}>
          <Logo />
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{t.title(data.kind)}</Text>
            <Text style={styles.number}>{data.number}</Text>
            {data.testMode && <Text style={styles.testBanner}>{t.test}</Text>}
          </View>
        </View>

        <View style={styles.addressRow}>
          <View style={styles.window}>
            <Text style={styles.senderLine}>
              {seller.legalName} · {seller.street} · {seller.postalCode} {seller.city}
            </Text>
            <View style={styles.buyer}>
              {buyer.company && <Text style={styles.bold}>{buyer.company}</Text>}
              <Text style={buyer.company ? {} : styles.bold}>{buyer.name}</Text>
              {buyer.address.map((line) => (
                <Text key={line}>{line}</Text>
              ))}
            </View>
          </View>
          <View style={styles.meta}>
            <MetaRow label={t.number} value={data.number} />
            <MetaRow label={t.issued} value={t.day(data.issuedAt)} />
            <MetaRow label={t.customerNumber} value={buyer.customerNumber} />
            <MetaRow label={t.reference(data.reference.type)} value={data.reference.number} />
            {buyer.vatId && <MetaRow label={t.vatId} value={buyer.vatId} />}
            <MetaRow label={t.service} value={t.serviceDate(data.serviceDate)} />
          </View>
        </View>

        <View style={styles.body}>
          <Text style={styles.intro}>
            {t.greeting(buyer.name)}
            {'\n'}
            {t.intro(data)}
          </Text>

          <View style={styles.table}>
            <View style={styles.head} fixed>
              <Text style={styles.colPos}>{t.position}</Text>
              <Text style={styles.colText}>{t.description}</Text>
              <Text style={styles.colQty}>{t.quantityHeader}</Text>
              <Text style={styles.colAmount}>{t.amount}</Text>
            </View>
            {data.lines.map((line, index) => (
              <View key={`${index}-${line.title}`} style={styles.row} wrap={false}>
                <Text style={styles.colPos}>{index + 1}</Text>
                <Text style={styles.colText}>{line.title}</Text>
                <Text style={styles.colQty}>
                  {line.hours !== null && line.rate !== null
                    ? t.quantity(line.hours, line.rate)
                    : '1'}
                </Text>
                <Text style={styles.colAmount}>{t.euros(line.net)}</Text>
              </View>
            ))}
            {data.discount && (
              <View style={[styles.row, styles.discount]} wrap={false}>
                <Text style={styles.colPos} />
                <Text style={styles.colText}>
                  {t.discount(data.discount.code, data.discount.percent)}
                </Text>
                <Text style={styles.colQty} />
                <Text style={styles.colAmount}>{t.negative(data.discount.amount)}</Text>
              </View>
            )}
          </View>

          <View style={styles.summary} wrap={false}>
            <View style={styles.side}>
              <View style={styles.stamp}>
                <Svg viewBox="0 0 12 12" width={8} height={8}>
                  <Path
                    d="M2 6.5 4.8 9 10 3"
                    stroke={color.sageDark}
                    strokeWidth={1.8}
                    fill="none"
                  />
                </Svg>
                <Text style={styles.stampText}>
                  {t.paid(t.day(data.paidAt), data.paymentMethod)}
                </Text>
              </View>
              {taxNote && <Text style={styles.note}>{taxNote}</Text>}
              {data.recurring.length > 0 && (
                <View style={styles.recurring}>
                  <Text style={styles.smallHeading}>{t.recurringTitle}</Text>
                  {data.recurring.map((item, index) => (
                    <View key={index} style={styles.totalRow}>
                      <Text style={styles.totalLabel}>{t.recurring(item)}</Text>
                      <Text style={styles.totalValue}>
                        {t.euros(item.amount)} {t.per(item.interval)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
            <View style={styles.totals}>
              {data.discount && <TotalRow label={t.subtotal} value={t.euros(linesNet)} />}
              {data.discount && (
                <TotalRow
                  label={t.discount(data.discount.code, data.discount.percent)}
                  value={t.negative(data.discount.amount)}
                  tone="discount"
                />
              )}
              <TotalRow label={t.net} value={t.euros(data.document.net)} />
              {showVat && (
                <TotalRow label={t.vat(data.vatRate)} value={t.euros(data.document.vat)} />
              )}
              <View style={styles.grand}>
                <Text>{partial ? t.orderTotal : t.total}</Text>
                <Text>{t.euros(data.document.gross)}</Text>
              </View>

              {deductionRows(data, t).map((row) => (
                <View key={row.key}>
                  <TotalRow label={row.label} value={row.value} tone="muted" />
                  {row.detail && <Text style={styles.deductionDetail}>{row.detail}</Text>}
                </View>
              ))}

              <View style={styles.dueBox}>
                <View style={styles.dueRow}>
                  <Text>{partial ? t.thisInvoice(data.kind, data.depositPercent) : t.due}</Text>
                  <Text style={styles.dueAmount}>{t.euros(data.due.gross)}</Text>
                </View>
                {showVat && (
                  <Text style={styles.dueSmall}>
                    {t.netAmount} {t.euros(data.due.net)} · {t.vatAmount} {data.vatRate} %{' '}
                    {t.euros(data.due.vat)}
                  </Text>
                )}
              </View>
            </View>
          </View>

          {seller.footerNote && (
            <Text style={[styles.note, styles.muted]}>{seller.footerNote}</Text>
          )}
        </View>

        <Footer data={data} t={t} />
        <Text
          style={styles.pageNumber}
          fixed
          render={({ pageNumber, totalPages }) => t.page(pageNumber, totalPages)}
        />
      </Page>
    </Document>
  )
}
