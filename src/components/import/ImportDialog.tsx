import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { transactionsApi } from '../../api/transactions'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useSingleRun } from '../../hooks/useSingleRun'
import { useImportTransactions } from '../../hooks/useTransactions'
import { errorMessage, isUnanswered } from '../../lib/apiError'
import { parseRows, SpreadsheetError, type ImportRow, type LineIssue } from '../../lib/importRows'
import { readSpreadsheet } from '../../lib/readSpreadsheet'
import { findRepeated, resolveRepeated } from '../../lib/repeatedRows'
import type { ImportResult } from '../../types/transactionImport'
import { Button } from '../shared/Button'
import { Dialog } from '../shared/Dialog'
import { Spinner } from '../shared/Spinner'
import { ImportSummary } from './ImportSummary'
import { RepeatedStep, type OpenGroup, type RepeatChoices } from './RepeatedStep'

type Step =
  | { name: 'reading' }
  | { name: 'refused'; message: string }
  | { name: 'repeated'; rows: ImportRow[]; groups: OpenGroup[]; choices: RepeatChoices }
  | { name: 'preview'; rows: ImportRow[]; result: ImportResult }
  | { name: 'done'; result: ImportResult; alreadySaved: boolean }

/** Longer than the gap of a double press. */
const SETTLE_MS = 500
const NOTHING: ImportResult = { imported: 0, newCategories: [], skipped: [] }
const LOST_CONNECTION = 'A conexão caiu e não sabemos se a importação terminou. Tente de novo: nada será duplicado.'

const preview = (rows: ImportRow[]): Promise<ImportResult> =>
  rows.length === 0 ? Promise.resolve(NOTHING) : transactionsApi.import({ dryRun: true, rows }).then((r) => r.data.data)

/** What to tell when the file, or its preview, cannot be shown. */
function refusalOf(error: unknown): string {
  if (error instanceof SpreadsheetError) return error.message
  const { message, status } = (error ?? {}) as { message?: string; status?: number }
  return status !== undefined && status < 500 && message
    ? message
    : 'Não foi possível conferir a planilha. Verifique sua conexão e tente de novo.'
}

/** Reads a spreadsheet, asks about equal rows, shows what will happen and only then imports it. */
export function ImportDialog({ file, onClose }: { file: File; onClose: () => void }) {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const [step, setStep] = useState<Step>({ name: 'reading' })
  const [errors, setErrors] = useState<LineIssue[]>([])
  const [saveError, setSaveError] = useState<{ message: string; uncertain: boolean } | null>(null)
  const importTransactions = useImportTransactions()
  const isSaving = importTransactions.isPending
  const flex = isMobile ? 1 : undefined
  // The second half of a double press on "Continuar" lands on "Importar", or outside the dialog, now smaller.
  const [settling, setSettling] = useState(false)
  const settleTimer = useRef<number | undefined>(undefined)
  const settle = () => {
    window.clearTimeout(settleTimer.current)
    setSettling(true)
    settleTimer.current = window.setTimeout(() => setSettling(false), SETTLE_MS)
  }
  useEffect(() => () => window.clearTimeout(settleTimer.current), [])

  useEffect(() => {
    // Closed, or started again by StrictMode: a late answer must not change anything.
    let cancelled = false
    const start = async (): Promise<Step> => {
      const { rows, errors } = parseRows(await readSpreadsheet(file))
      if (!cancelled) setErrors(errors)
      const result = await preview(rows)
      // Rows that are all in the app already need no answer.
      const known = new Set(result.skipped.filter((s) => s.reason === 'duplicate').map((s) => s.line))
      const groups = findRepeated(rows)
        .map((group) => ({ ...group, known: group.rows.filter((row) => known.has(row.line)).length }))
        .filter((group) => group.known < group.rows.length)
      return groups.length > 0 ? { name: 'repeated', rows, groups, choices: new Map() } : { name: 'preview', rows, result }
    }
    start()
      .catch((error: unknown): Step => ({ name: 'refused', message: refusalOf(error) }))
      .then((next) => { if (!cancelled) setStep(next) })
    return () => { cancelled = true }
  }, [file])

  const resolve = async () => {
    if (step.name !== 'repeated') return
    const rows = resolveRepeated(step.rows, step.choices)
    setStep({ name: 'reading' })
    settle()
    const next = await preview(rows).then(
      (result): Step => ({ name: 'preview', rows, result }),
      (error: unknown): Step => ({ name: 'refused', message: refusalOf(error) }),
    )
    setStep(next)
    settle()
  }

  const save = useSingleRun(async () => {
    if (step.name !== 'preview') return
    // Known rows go too: the API compares by count, and would take the rest for them.
    const leftOut = new Set(step.result.skipped.filter((s) => s.reason !== 'duplicate').map((s) => s.line))
    const retrying = saveError?.uncertain ?? false
    setSaveError(null)
    try {
      const result = await importTransactions.mutateAsync(step.rows.filter((row) => !leftOut.has(row.line)))
      const alreadySaved = retrying && result.imported === 0 && result.skipped.every((s) => s.reason === 'duplicate')
      if (!alreadySaved && result.imported === step.result.imported) {
        toast.success(result.imported === 1 ? '1 transação importada.' : `${result.imported} transações importadas.`)
        onClose()
        return
      }
      setStep({ name: 'done', result, alreadySaved })
    } catch (error) {
      const uncertain = isUnanswered(error)
      setSaveError({ message: uncertain ? LOST_CONNECTION : errorMessage(error, 'Não foi possível importar'), uncertain })
    }
  })

  const close = () => { if (!isSaving) onClose() }

  const canImport = step.name === 'preview' && step.result.imported > 0
  return (
    <Dialog
      title={step.name === 'done' ? 'Importação concluída' : step.name === 'repeated' ? 'Há registros repetidos na planilha' : `Importar planilha: ${file.name}`}
      maxWidth={520}
      onClose={() => { if (!settling) close() }}
      footer={
        <>
          {step.name === 'preview' && (
            <div role="alert" style={{ fontSize: '13px', lineHeight: 1.5, color: colors.expense, marginBottom: saveError ? '10px' : 0 }}>{saveError?.message}</div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            {step.name === 'refused' || step.name === 'done' ? (
              <Button key="close" autoFocus onClick={close} style={{ flex }}>Fechar</Button>
            ) : step.name === 'repeated' ? (
              // Its own keys: each question starts with the focus on the exit button.
              <>
                <Button key="cancel-repeated" autoFocus onClick={close} style={{ flex }}>Cancelar</Button>
                <Button key="continue" variant="primary" disabled={step.choices.size < step.groups.length} onClick={() => void resolve()} style={{ flex }}>Continuar</Button>
              </>
            ) : (
              <>
                <Button key="cancel" autoFocus onClick={close} disabled={isSaving} style={{ flex }}>Cancelar</Button>
                <Button variant="primary" onClick={() => void save()} disabled={!canImport || settling} busy={isSaving} style={{ flex }}>
                  {isSaving ? 'Importando…' : saveError?.uncertain ? 'Tentar de novo' : canImport ? `Importar ${step.result.imported}` : 'Importar'}
                </Button>
              </>
            )}
          </div>
        </>
      }
    >
      {step.name === 'reading' && (
        <p role="status" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 0 22px', fontSize: '14px', color: colors.textSecondary }}>
          <Spinner /> Conferindo a planilha…
        </p>
      )}
      {step.name === 'repeated' && (
        <>
          <p role="status" style={{ fontSize: '14px', lineHeight: 1.6, color: colors.textSecondary, marginBottom: '16px' }}>
            Estas linhas têm os mesmos dados. Escolha o que fazer com elas.
          </p>
          <RepeatedStep groups={step.groups} choices={step.choices} onChange={(choices) => setStep({ ...step, choices })} />
        </>
      )}
      {step.name === 'refused' && (
        <p role="alert" style={{ padding: '2px 0 20px', fontSize: '14px', lineHeight: 1.6, color: colors.textPrimary, overflowWrap: 'anywhere' }}>{step.message}</p>
      )}
      {step.name === 'preview' && <ImportSummary result={step.result} errors={errors} done={false} />}
      {step.name === 'done' && (step.alreadySaved
        ? <p style={{ padding: '2px 0 20px', fontSize: '14px', lineHeight: 1.6, color: colors.textPrimary }}>A importação já tinha sido concluída.</p>
        : <ImportSummary result={step.result} errors={errors} done />)}
    </Dialog>
  )
}
