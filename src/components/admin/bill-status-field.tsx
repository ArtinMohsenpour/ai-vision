'use client'

import { SelectField, useDocumentInfo } from '@payloadcms/ui'
import type { SelectFieldClientComponent } from 'payload'

import { billHasPaymentActivity } from '@/lib/shop/bill-visibility'
import type { Bill } from '@/payload-types'

const BillStatusField: SelectFieldClientComponent = ({ field, ...props }) => {
  const { data } = useDocumentInfo()
  const saved = data as Partial<Bill> | undefined
  const status = saved?.status ?? 'draft'
  const pending = saved?.payments?.some((payment) => payment.status === 'pending')
  const canCancel = status === 'sent' && !pending && !saved?.amountPaid
  const options = field.options.filter((option) => {
    const value = typeof option === 'string' ? option : option.value
    return (
      value === status ||
      (status === 'draft' && value === 'sent') ||
      (canCancel && value === 'cancelled')
    )
  })
  const canDelete = !billHasPaymentActivity(saved ?? {})
  const description = {
    draft:
      'Choose Sent and save to show this bill in the customer account. Use the document menu to delete a draft.',
    sent: canCancel
      ? 'Choose Cancelled and save to close payment. Duplicate this bill to prepare a correction.' +
        (canDelete ? ' You can also delete this unused bill from the document menu.' : '')
      : 'This bill has a received or processing payment. Review the payment details below.',
    cancelled: canDelete
      ? 'Payment is closed. Use the document menu to delete this bill or duplicate it for a correction.'
      : 'Payment is closed. Duplicate this bill from the document menu to issue a correction.',
  }[status]
  return (
    <SelectField
      {...props}
      field={{
        ...field,
        options,
        admin: {
          ...field.admin,
          placeholder: field.admin?.placeholder,
          isSortable: false,
          description,
          isClearable: false,
        },
      }}
      readOnly={props.readOnly || options.length === 1}
    />
  )
}
export default BillStatusField
