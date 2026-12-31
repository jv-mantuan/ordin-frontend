import type { CSSProperties } from 'react'
import { formatBRL, parsePastedAmount } from '../../lib/money'

interface MoneyInputProps {
  /** "" or formatted, e.g. "R$ 1.234,56". Read it with parseAmount(). */
  value: string
  onChange: (value: string) => void
  style?: CSSProperties
}

/** More digits than this lose cents; the forms refuse amounts far below it. */
const MAX_DIGITS = 15

/** Currency field filled from the cents, like a bank app: typing 123456 reads "R$ 1.234,56". */
export function MoneyInput({ value, onChange, style }: MoneyInputProps) {
  return (
    <input
      value={value}
      inputMode="numeric"
      autoComplete="off"
      placeholder={formatBRL(0)}
      style={{ ...style, fontVariantNumeric: 'tabular-nums' }}
      onChange={(e) => {
        const text = e.target.value
        const cents = Number(text.replace(/\D/g, '').slice(0, MAX_DIGITS))
        // Zero can be typed, but deleting the last digit empties the field.
        const emptied = cents === 0 && (text.length < value.length || !/\d/.test(text))
        onChange(emptied ? '' : formatBRL(cents / 100))
      }}
      onPaste={(e) => {
        // A pasted "1234" is R$ 1.234,00, not R$ 12,34. What is not clearly one amount is ignored: read as
        // typing, "50 reais" would become R$ 0,50.
        e.preventDefault()
        const pasted = parsePastedAmount(e.clipboardData.getData('text'))
        if (Number.isFinite(pasted)) onChange(formatBRL(pasted))
      }}
    />
  )
}
