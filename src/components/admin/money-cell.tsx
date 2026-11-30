import { formatEuros } from '@/lib/shop/money'

export default function MoneyCell({ cellData }: { cellData?: number | null }) {
  return <span>{cellData == null ? '—' : formatEuros(cellData, 'de')}</span>
}
