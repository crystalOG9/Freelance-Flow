import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEscapeKey } from '../../hooks/useEscapeKey';

const SIZE_MAX_WIDTH = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

/**
 * Accessible modal dialog with motion transitions, ESC/backdrop close, and sticky header/footer.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  icon: Icon,
  size = 'md',
  footer,
  children,
  labelledBy = 'ff-modal-title',
  closeLabel = 'Close modal',
}) {
  useEscapeKey(open, onClose);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? labelledBy : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[var(--ff-overlay)] backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${
              SIZE_MAX_WIDTH[size] || SIZE_MAX_WIDTH.md
            } bg-[var(--ff-surface)] border border-[var(--ff-border)] rounded-t-2xl sm:rounded-2xl shadow-[var(--ff-shadow-dialog)] max-h-[92dvh] flex flex-col overflow-hidden`}
          >
            {(title || onClose) && (
              <div className="px-5 sm:px-6 py-4 border-b border-[var(--ff-border)] flex items-start justify-between gap-3 shrink-0 bg-[var(--ff-surface)]">
                <div className="flex items-start gap-3 min-w-0">
                  {Icon && (
                    <div className="w-9 h-9 rounded-xl bg-[var(--ff-coral-tint)] border border-[var(--ff-peach-border)] text-[var(--ff-coral-text)] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    {title && (
                      <h2
                        id={labelledBy}
                        className="text-base sm:text-lg font-bold text-[var(--ff-graphite)] tracking-tight leading-snug"
                      >
                        {title}
                      </h2>
                    )}
                    {description && (
                      <p className="mt-0.5 text-xs sm:text-sm text-[var(--ff-graphite-muted)]">
                        {description}
                      </p>
                    )}
                  </div>
                </div>
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={closeLabel}
                    className="p-1.5 rounded-lg text-[var(--ff-graphite-subtle)] hover:text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud)] transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 sm:py-5">{children}</div>

            {footer && (
              <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--ff-border)] bg-[var(--ff-surface-subtle)] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Attio / Linear-inspired slide-over detail drawer for client & project inspection.
 */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  badge,
  footer,
  widthClass = 'max-w-xl',
  children,
}) {
  useEscapeKey(open, onClose);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Detail drawer'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[var(--ff-overlay)] backdrop-blur-[2px] flex justify-end"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${widthClass} bg-[var(--ff-surface)] border-l border-[var(--ff-border)] h-full flex flex-col shadow-[var(--ff-shadow-drawer)]`}
          >
            <div className="px-5 sm:px-6 py-4 border-b border-[var(--ff-border)] flex items-start justify-between gap-3 shrink-0 bg-[var(--ff-surface)]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-[var(--ff-graphite)] tracking-tight truncate">
                    {title}
                  </h2>
                  {badge}
                </div>
                {subtitle && (
                  <p className="mt-0.5 text-xs sm:text-sm text-[var(--ff-graphite-muted)] truncate">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close panel"
                className="p-1.5 rounded-lg text-[var(--ff-graphite-subtle)] hover:text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud)] transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">{children}</div>

            {footer && (
              <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--ff-border)] bg-[var(--ff-surface-subtle)] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
                {footer}
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default Modal;
