import { Download, ExternalLink, Receipt, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { getPaymentReceiptPdfUrl } from '@/lib/api';
import { formatFullDateTimeInTimezone } from '@/lib/date';
import { formatCurrency } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import type { PaymentIntentDTO } from '@/types/contracts';

interface PaymentReceiptDialogProps {
  payment: PaymentIntentDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PaymentReceiptDialog({
  payment,
  open,
  onOpenChange,
}: PaymentReceiptDialogProps) {
  const displayTimezone = useUiStore((s) => s.displayTimezone);

  if (!payment) return null;

  const inlineUrl = getPaymentReceiptPdfUrl(payment.intentId, true);
  const downloadUrl = getPaymentReceiptPdfUrl(payment.intentId, false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="text-primary size-5" />
              PulsePay Receipt {payment.receiptNumber || payment.intentId}
            </DialogTitle>
            <Badge variant={payment.status === 'refunded' ? 'warning' : 'success'}>
              <ShieldCheck className="size-3" />
              {payment.status.toUpperCase()}
            </Badge>
          </div>
          <DialogDescription>
            {payment.doctorName || 'Consultation'} ·{' '}
            {formatCurrency(payment.amount, payment.currency)} ·{' '}
            {payment.paidAt
              ? formatFullDateTimeInTimezone(payment.paidAt, displayTimezone)
              : formatFullDateTimeInTimezone(payment.createdAt, displayTimezone)}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="bg-muted/35 grid grid-cols-1 gap-2 rounded-xl border p-3.5 text-xs sm:grid-cols-3">
            <div>
              <span className="text-muted-foreground block">Transaction Reference</span>
              <span className="font-mono font-semibold">
                {payment.transactionReference || '—'}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Method</span>
              <span className="font-semibold uppercase">
                {payment.paymentMethodType?.replace('_', ' ') || 'PulsePay'}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Gateway Events</span>
              <span className="font-mono">{payment.webhookEvents.length} signed HMAC events</span>
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Official INR Invoice PDF</span>
              <a
                href={inlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                Open in new tab
                <ExternalLink className="size-3" />
              </a>
            </div>
            <iframe
              title={`Receipt ${payment.receiptNumber || payment.intentId}`}
              src={inlineUrl}
              className="bg-muted h-[320px] w-full rounded-lg border sm:h-[420px]"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button asChild>
            <a
              href={downloadUrl}
              download={`Receipt-${payment.receiptNumber || payment.intentId}.pdf`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Download className="size-4" />
              Download Invoice PDF
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
