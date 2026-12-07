import * as React from 'react';
import {
  ArrowDownRight,
  CalendarRange,
  CheckCircle2,
  Download,
  IndianRupee,
  Percent,
  Receipt,
  TrendingUp,
  Video,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { PaymentReceiptDialog } from '@/components/PaymentReceiptDialog';
import { AppointmentStatusBadge } from '@/components/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { resolveBackendPath } from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatFullDateTimeInTimezone } from '@/lib/date';
import { cn, formatCurrency } from '@/lib/utils';
import type {
  DoctorAnalyticsDTO,
  DoctorAnalyticsWindowDTO,
  DoctorPayoutLedgerEntryDTO,
  PaymentIntentDTO,
} from '@/types/contracts';

type PeriodKey = 'today' | 'last7Days' | 'thisMonth' | 'allTime';

const PERIOD_META: Array<{ key: PeriodKey; label: string; shortLabel: string }> = [
  { key: 'today', label: 'Today', shortLabel: 'Today' },
  { key: 'last7Days', label: 'Last 7 Days', shortLabel: '7 Days' },
  { key: 'thisMonth', label: 'This Month', shortLabel: 'Month' },
  { key: 'allTime', label: 'All Time', shortLabel: 'All' },
];

function csvEscapeCell(val: string | number): string {
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadLedgerCsv(
  entries: DoctorPayoutLedgerEntryDTO[],
  currency: string
): void {
  const headers = [
    'Appointment Code',
    'Date',
    'Time Slot',
    'Patient',
    'Visit Mode',
    'Visit Status',
    'Payment Status',
    'Payment Method',
    `Gross Fee (${currency})`,
    'Platform Fee Rate (%)',
    `Platform Fee Deducted (${currency})`,
    `Net Doctor Earnings (${currency})`,
  ];

  const rows = entries.map((e) => [
    e.appointmentCode,
    e.date,
    e.timeSlot,
    e.patientName,
    e.visitType,
    e.appointmentStatus,
    e.paymentStatus,
    e.paymentMethodType ?? '-',
    e.grossAmount,
    Math.round(e.platformFeeRate * 100),
    e.platformFeeDeducted,
    e.netEarnings,
  ]);

  const csvLines = [headers, ...rows]
    .map((line) => line.map(csvEscapeCell).join(','))
    .join('\r\n');

  const blob = new Blob([`\uFEFF${csvLines}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pulsehealth-payout-statement-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function DoctorExecutiveSummary({
  analytics,
  isLoading,
}: {
  analytics?: DoctorAnalyticsDTO;
  isLoading: boolean;
}) {
  const [period, setPeriod] = React.useState<PeriodKey>('thisMonth');

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (!analytics) return null;

  const currency = analytics.currency || 'INR';
  const feePct = Math.round(analytics.platformFeeRate * 100);
  const win: DoctorAnalyticsWindowDTO = analytics[period];
  const periodLabel = PERIOD_META.find((m) => m.key === period)?.label ?? 'This Month';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <CalendarRange className="text-primary size-3.5" />
          <span>
            Practice Settlement Overview · Clinic Timezone:{' '}
            <span className="font-mono text-foreground">{analytics.clinicTimezone}</span>
          </span>
        </div>

        <ToggleGroup
          type="single"
          value={period}
          onValueChange={(val) => {
            if (val === 'today' || val === 'last7Days' || val === 'thisMonth' || val === 'allTime') {
              setPeriod(val);
            }
          }}
        >
          {PERIOD_META.map((item) => (
            <ToggleGroupItem key={item.key} value={item.key} size="sm" className="text-xs">
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>Bookings ({periodLabel})</span>
              <CalendarRange className="text-primary size-4" />
            </CardDescription>
            <CardTitle className="tabular-nums text-2xl">{win.totalBookings}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
            <Badge variant="outline" className="tabular-nums">
              Today: {analytics.today.totalBookings}
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              7d: {analytics.last7Days.totalBookings}
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              Month: {analytics.thisMonth.totalBookings}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>Completed ({periodLabel})</span>
              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
            </CardDescription>
            <CardTitle className="tabular-nums text-2xl">
              {win.completedCount}
              <span className="text-muted-foreground ml-1.5 text-xs font-normal">
                ({analytics.completionRatePercent}% lifetime completion)
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-xs">
            <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
              <div
                className="bg-primary h-full transition-all"
                style={{ width: `${Math.min(100, Math.max(4, analytics.completionRatePercent))}%` }}
              />
            </div>
            <span className="text-muted-foreground text-[11px]">
              Confirmed: {win.confirmedCount} · Pending: {win.pendingCount}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>Gross Fee Billed ({periodLabel})</span>
              <IndianRupee className="text-primary size-4" />
            </CardDescription>
            <CardTitle className="tabular-nums text-2xl">
              {formatCurrency(win.grossEarnings, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{win.paidBookingsCount} paid consultations</span>
            {win.platformFeeDeducted > 0 && (
              <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-medium tabular-nums">
                <ArrowDownRight className="size-3" />
                {formatCurrency(win.platformFeeDeducted, currency)} ({feePct}%)
              </span>
            )}
          </CardContent>
        </Card>

        <Card className="border-emerald-500/30 bg-gradient-to-br from-emerald-500/8 via-card to-card">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between text-emerald-700 dark:text-emerald-300 font-medium">
              <span>Net Earnings ({periodLabel})</span>
              <Wallet className="size-4" />
            </CardDescription>
            <CardTitle className="tabular-nums text-2xl text-emerald-700 dark:text-emerald-300">
              {formatCurrency(win.netEarnings, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
            <span>After {feePct}% platform fee</span>
            <Badge variant="success" className="text-[10px]">
              {100 - feePct}% Payout Share
            </Badge>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function DoctorEarningsPanel({
  analytics,
  payments,
  displayTimezone,
}: {
  analytics?: DoctorAnalyticsDTO;
  payments: PaymentIntentDTO[];
  displayTimezone: string;
}) {
  const [ledgerFilter, setLedgerFilter] = React.useState<'all' | 'paid' | 'completed' | 'refunded'>(
    'all'
  );
  const [viewerPayment, setViewerPayment] = React.useState<PaymentIntentDTO | null>(null);

  if (!analytics) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const currency = analytics.currency || 'INR';
  const feePct = Math.round(analytics.platformFeeRate * 100);
  const paymentByIntentId = new Map(payments.map((pi) => [pi.intentId, pi]));

  const maxTrendEarnings = Math.max(
    1,
    ...analytics.dailyTrend.map((d) => d.netEarnings)
  );
  const maxTrendBookings = Math.max(
    1,
    ...analytics.dailyTrend.map((d) => d.totalBookings)
  );

  const filteredLedger = analytics.recentLedger.filter((entry) => {
    if (ledgerFilter === 'paid') return entry.paymentStatus === 'paid';
    if (ledgerFilter === 'completed') return entry.appointmentStatus === 'completed';
    if (ledgerFilter === 'refunded') return entry.paymentStatus === 'refunded';
    return true;
  });

  const windowCards: Array<{ title: string; subtitle: string; data: DoctorAnalyticsWindowDTO }> = [
    { title: 'Today', subtitle: 'Current clinic day', data: analytics.today },
    { title: 'Last 7 Days', subtitle: 'Rolling weekly window', data: analytics.last7Days },
    { title: 'This Month', subtitle: 'Calendar month to date', data: analytics.thisMonth },
    { title: 'All Time', subtitle: 'Cumulative settlements', data: analytics.allTime },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Period Comparison Matrix */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {windowCards.map((w) => (
          <Card key={w.title}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{w.title}</CardTitle>
                <Badge variant="outline" className="tabular-nums">
                  {w.data.totalBookings} booking{w.data.totalBookings === 1 ? '' : 's'}
                </Badge>
              </div>
              <CardDescription>{w.subtitle}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Completed / Paid</span>
                <span className="tabular-nums font-medium">
                  {w.data.completedCount} completed · {w.data.paidBookingsCount} paid
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Gross Collection</span>
                <span className="tabular-nums font-semibold">
                  {formatCurrency(w.data.grossEarnings, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                <span className="inline-flex items-center gap-1">
                  <Percent className="size-3" />
                  Platform Fee ({feePct}%)
                </span>
                <span className="tabular-nums font-medium">
                  −{formatCurrency(w.data.platformFeeDeducted, currency)}
                </span>
              </div>
              <div className="border-t pt-2 flex items-center justify-between">
                <span className="font-semibold text-foreground">Doctor Net Payout</span>
                <span className="tabular-nums text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(w.data.netEarnings, currency)}
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 7-Day Trend Bar Chart */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <TrendingUp className="text-primary size-5" />
              Last 7 Days Consultation Volume &amp; Net Revenue
            </CardTitle>
            <CardDescription>
              Daily bookings and net doctor payouts (INR) after {feePct}% PulseHealth platform fee
              deduction.
            </CardDescription>
          </div>
          <Badge variant="secondary" className="w-fit tabular-nums">
            Avg Fee: {formatCurrency(analytics.averageConsultationFee, currency)}
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-2 sm:gap-4 pt-4">
            {analytics.dailyTrend.map((point, index) => {
              const heightPct =
                point.netEarnings > 0
                  ? Math.max(18, Math.round((point.netEarnings / maxTrendEarnings) * 100))
                  : point.totalBookings > 0
                    ? Math.max(12, Math.round((point.totalBookings / maxTrendBookings) * 50))
                    : 6;
              const isToday = index === analytics.dailyTrend.length - 1;

              return (
                <div
                  key={point.date}
                  title={`${point.date}: ${point.totalBookings} bookings · Gross ${formatCurrency(
                    point.grossEarnings,
                    currency
                  )} · Platform Fee -${formatCurrency(
                    point.platformFeeDeducted,
                    currency
                  )} · Net ${formatCurrency(point.netEarnings, currency)}`}
                  className="flex flex-col items-center gap-2"
                >
                  <span className="text-muted-foreground tabular-nums text-[10px] font-medium sm:text-xs">
                    {point.netEarnings > 0 ? formatCurrency(point.netEarnings, currency) : '—'}
                  </span>
                  <div className="bg-muted/40 flex h-36 w-full items-end justify-center rounded-lg border p-1.5">
                    <div
                      className={cn(
                        'w-full max-w-10 rounded-md transition-all',
                        point.netEarnings > 0
                          ? isToday
                            ? 'bg-emerald-500'
                            : 'bg-primary/85'
                          : point.totalBookings > 0
                            ? 'bg-primary/35'
                            : 'bg-muted-foreground/20'
                      )}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <div className="flex flex-col items-center text-center">
                    <span
                      className={cn(
                        'text-[11px] font-semibold',
                        isToday ? 'text-primary' : 'text-foreground'
                      )}
                    >
                      {isToday ? 'Today' : point.label}
                    </span>
                    <span className="text-muted-foreground tabular-nums text-[10px]">
                      {point.totalBookings} visit{point.totalBookings === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Settlement & Platform Fee Ledger */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Receipt className="text-primary size-5" />
              Consultation Payout &amp; Platform Fee Ledger
            </CardTitle>
            <CardDescription>
              Per-booking financial breakdown showing patient payment, {feePct}% platform fee
              deduction, and net physician settlement.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              value={ledgerFilter}
              onValueChange={(val) => {
                if (val === 'all' || val === 'paid' || val === 'completed' || val === 'refunded') {
                  setLedgerFilter(val);
                }
              }}
            >
              <ToggleGroupItem value="all" size="sm" className="text-xs">
                All ({analytics.recentLedger.length})
              </ToggleGroupItem>
              <ToggleGroupItem value="paid" size="sm" className="text-xs">
                Paid
              </ToggleGroupItem>
              <ToggleGroupItem value="completed" size="sm" className="text-xs">
                Completed
              </ToggleGroupItem>
              <ToggleGroupItem value="refunded" size="sm" className="text-xs">
                Refunded
              </ToggleGroupItem>
            </ToggleGroup>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={filteredLedger.length === 0}
              onClick={() => {
                downloadLedgerCsv(filteredLedger, currency);
                toast.success('Exported clinician payout statement (.csv)');
              }}
            >
              <Download className="size-3.5" />
              Export CSV
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {filteredLedger.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              No consultation entries match this ledger filter.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Booking</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Visit &amp; Payment</TableHead>
                    <TableHead className="text-right">Gross Fee</TableHead>
                    <TableHead className="text-right">Platform Fee ({feePct}%)</TableHead>
                    <TableHead className="text-right">Net Earned</TableHead>
                    <TableHead className="text-right">Receipt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLedger.map((entry) => {
                    const matchedPayment = entry.paymentIntentId
                      ? paymentByIntentId.get(entry.paymentIntentId)
                      : undefined;

                    return (
                      <TableRow key={entry.appointmentId}>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-mono text-xs font-semibold">
                              {entry.appointmentCode}
                            </span>
                            <span className="text-muted-foreground text-[11px]">
                              {formatFullDateTimeInTimezone(entry.scheduledStartUtc, displayTimezone)}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 text-sm font-medium">
                            <span>{entry.patientName}</span>
                            {entry.visitType === 'video' && (
                              <Video className="text-primary size-3.5 shrink-0" />
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <AppointmentStatusBadge status={entry.appointmentStatus} />
                            <Badge
                              variant={
                                entry.paymentStatus === 'paid'
                                  ? 'success'
                                  : entry.paymentStatus === 'refunded'
                                    ? 'warning'
                                    : 'outline'
                              }
                              className="capitalize text-[10px]"
                            >
                              {entry.paymentStatus}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-sm">
                          {entry.grossAmount > 0
                            ? formatCurrency(entry.grossAmount, currency)
                            : '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs text-amber-600 dark:text-amber-400">
                          {entry.platformFeeDeducted > 0
                            ? `−${formatCurrency(entry.platformFeeDeducted, currency)}`
                            : '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                          {entry.netEarnings > 0
                            ? formatCurrency(entry.netEarnings, currency)
                            : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          {matchedPayment ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => setViewerPayment(matchedPayment)}
                            >
                              <Receipt className="size-3.5" />
                              Receipt
                            </Button>
                          ) : entry.receiptPdfUrl ? (
                            <Button asChild size="sm" variant="outline" className="h-7 px-2 text-xs">
                              <a
                                href={resolveBackendPath(entry.receiptPdfUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                PDF
                              </a>
                            </Button>
                          ) : (
                            <span className="text-muted-foreground text-xs">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <PaymentReceiptDialog
        payment={viewerPayment}
        open={Boolean(viewerPayment)}
        onOpenChange={(open) => {
          if (!open) setViewerPayment(null);
        }}
      />
    </div>
  );
}
