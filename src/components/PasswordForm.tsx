import { motion, useAnimationControls } from 'framer-motion'
import { Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { FestiveButton } from './ui'

interface PasswordFormProps {
  /** Text on the confirm button, e.g. "Unlock". */
  submitLabel: ReactNode
  submitVariant?: 'red' | 'green'
  /** Checks the password on the server. Resolve to null on success, or an error message. */
  onSubmit: (password: string) => Promise<string | null>
  onCancel: () => void
  children?: ReactNode
}

/** Password input with Show/Hide toggle. The password is verified by the server, never in the browser. */
export function PasswordForm({ submitLabel, submitVariant = 'green', onSubmit, onCancel, children }: PasswordFormProps) {
  const [value, setValue] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const shake = useAnimationControls()
  const id = useId()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (checking || !value) return
    setChecking(true)
    const problem = await onSubmit(value)
    setChecking(false)
    if (problem === null) {
      setValue('')
      setError(null)
      return
    }
    setError(problem)
    setValue('')
    void shake.start({ x: [0, -10, 10, -8, 8, -4, 0], transition: { duration: 0.45 } })
    inputRef.current?.focus()
  }

  return (
    <form onSubmit={submit} autoComplete="off">
      <label htmlFor={id} className="mb-2 block font-semibold text-pine-dark/80">
        Password
      </label>
      <motion.div animate={shake} className="relative">
        <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-pine-dark/40" />
        <input
          id={id}
          ref={inputRef}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setError(null)
          }}
          autoFocus
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={checking}
          aria-invalid={error !== null}
          aria-describedby={`${id}-error`}
          placeholder="Enter password"
          className={`w-full rounded-2xl border-2 bg-white py-3 pl-11 pr-24 text-lg outline-none transition focus:ring-4 ${
            error ? 'border-santa focus:ring-santa/15' : 'border-pine/25 focus:border-pine focus:ring-pine/15'
          }`}
        />
        <button
          type="button"
          onClick={() => {
            setVisible((v) => !v)
            inputRef.current?.focus()
          }}
          aria-pressed={visible}
          className="absolute right-2 top-1/2 flex -translate-y-1/2 cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-pine-dark/70 transition hover:bg-black/5 hover:text-pine-dark"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          {visible ? 'Hide' : 'Show'}
        </button>
      </motion.div>

      <p id={`${id}-error`} role="alert" className="mt-2 min-h-6 font-semibold text-santa">
        {error}
      </p>

      {children}

      <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <FestiveButton variant="outline" onClick={onCancel} disabled={checking}>
          Cancel
        </FestiveButton>
        <FestiveButton type="submit" variant={submitVariant} disabled={!value || checking}>
          {checking ? <Loader2 className="size-5 animate-spin" /> : null}
          {checking ? 'Checking…' : submitLabel}
        </FestiveButton>
      </div>
    </form>
  )
}
