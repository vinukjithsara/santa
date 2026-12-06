import { AnimatePresence, motion, type HTMLMotionProps } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

type Variant = 'red' | 'green' | 'gold' | 'ghost' | 'outline'
type Size = 'sm' | 'md' | 'lg' | 'xl'

const VARIANTS: Record<Variant, string> = {
  red: 'bg-gradient-to-b from-santa-light to-santa text-white border-gold shadow-[0_6px_0_#5c0614,0_12px_24px_rgba(0,0,0,0.35)] hover:from-[#ef4b5e]',
  green:
    'bg-gradient-to-b from-pine-light to-pine text-white border-gold/80 shadow-[0_6px_0_#073d1f,0_12px_24px_rgba(0,0,0,0.3)] hover:from-[#27a35b]',
  gold: 'bg-gradient-to-b from-gold-light to-gold text-santa-dark border-white/70 shadow-[0_6px_0_#8a6305,0_12px_24px_rgba(0,0,0,0.3)]',
  ghost: 'bg-white/10 text-white border-white/30 hover:bg-white/20 shadow-none',
  outline: 'bg-transparent text-pine-dark border-pine-dark/25 hover:bg-black/5 shadow-none',
}

const SIZES: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-sm rounded-xl border-2 gap-1.5',
  md: 'px-5 py-2.5 text-base rounded-2xl border-2 gap-2',
  lg: 'px-7 py-3.5 text-lg sm:text-xl rounded-2xl border-[3px] gap-2.5',
  xl: 'px-8 py-5 text-xl sm:text-3xl rounded-3xl border-4 gap-3 tracking-wide',
}

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant
  size?: Size
  children: ReactNode
}

export function FestiveButton({ variant = 'red', size = 'md', className = '', disabled, children, ...rest }: ButtonProps) {
  return (
    <motion.button
      type="button"
      whileHover={disabled ? undefined : { scale: 1.03, y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97, y: 4 }}
      disabled={disabled}
      className={`inline-flex cursor-pointer items-center justify-center font-bold uppercase transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-gold/70 disabled:cursor-not-allowed disabled:opacity-45 disabled:saturate-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  )
}

interface ModalProps {
  open: boolean
  onClose?: () => void
  title: ReactNode
  icon?: ReactNode
  children: ReactNode
  wide?: boolean
}

export function Modal({ open, onClose, title, icon, children, wide }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    panelRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose?.()
          }}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            className={`candy-border paper-texture relative flex max-h-[92dvh] w-full flex-col rounded-3xl text-pine-dark shadow-2xl outline-none ${wide ? 'max-w-2xl' : 'max-w-md'}`}
            initial={{ scale: 0.85, y: 30, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, y: 20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          >
            <div className="flex items-center gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
              {icon && <div className="text-santa">{icon}</div>}
              <h2 className="flex-1 font-display text-2xl font-bold text-santa sm:text-3xl">{title}</h2>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="cursor-pointer rounded-full p-2 text-pine-dark/60 transition hover:bg-black/5 hover:text-santa"
                >
                  <X className="size-6" />
                </button>
              )}
            </div>
            <div className="overflow-y-auto px-5 pb-6 pt-3 sm:px-7">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

interface ConfirmProps {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  icon?: ReactNode
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel = 'Cancel', danger, icon, onConfirm, onCancel }: ConfirmProps) {
  return (
    <Modal open={open} onClose={onCancel} title={title} icon={icon}>
      <div className="text-base leading-relaxed text-pine-dark/85 sm:text-lg">{message}</div>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <FestiveButton variant="outline" onClick={onCancel}>
          {cancelLabel}
        </FestiveButton>
        <FestiveButton variant={danger ? 'red' : 'green'} onClick={onConfirm}>
          {confirmLabel}
        </FestiveButton>
      </div>
    </Modal>
  )
}
