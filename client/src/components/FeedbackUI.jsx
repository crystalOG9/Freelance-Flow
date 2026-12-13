import { AlertTriangle, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { Button, Modal } from './ui';

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  loading = false,
  onCancel,
  onConfirm,
}) {
  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onCancel}
      title={title}
      icon={danger ? AlertTriangle : undefined}
      size="sm"
      labelledBy="confirm-modal-title"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            size="sm"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-[var(--ff-graphite-muted)] leading-relaxed">{message}</p>
    </Modal>
  );
}

export function ProUpgradeModal({ open, reason, onClose, onUpgrade, upgrading = false }) {
  return (
    <Modal
      open={open}
      onClose={upgrading ? undefined : onClose}
      title="Upgrade to FreelanceFlow Pro"
      description="Unlimited clients and downloadable PDF invoices"
      icon={ArrowUpRight}
      size="md"
      labelledBy="pro-upgrade-title"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={upgrading}>
            Stay on Free
          </Button>
          <Button variant="primary" size="sm" onClick={onUpgrade} loading={upgrading}>
            Switch to Pro Plan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {reason && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 leading-relaxed">
            {reason}
          </div>
        )}

        <ul className="space-y-2.5 text-sm text-[var(--ff-graphite-muted)]">
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--ff-coral-text)] shrink-0" />
            <span>Remove the 2-client Free workspace ceiling</span>
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--ff-coral-text)] shrink-0" />
            <span>Download crisp, audit-ready PDF invoices</span>
          </li>
        </ul>
      </div>
    </Modal>
  );
}
