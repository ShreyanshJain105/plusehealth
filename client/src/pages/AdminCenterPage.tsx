import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  FileText,
  GraduationCap,
  IndianRupee,
  MapPin,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { PaymentReceiptDialog } from '@/components/PaymentReceiptDialog';
import { AuditOutcomeBadge, VerificationStatusBadge } from '@/components/StatusBadge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  useAdminAuditLogsQuery,
  useAdminDoctorsQuery,
  useAdminMetricsQuery,
  usePaymentsQuery,
  useVerifyDoctorMutation,
} from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage } from '@/lib/api';
import { formatFullDateTimeInTimezone } from '@/lib/date';
import { formatCurrency, getInitials } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import type {
  AuditLogDTO,
  DoctorProfileDTO,
  PaymentIntentDTO,
  VerificationStatus,
} from '@/types/contracts';

export function AdminCenterPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'audit' || tabParam === 'payments' ? tabParam : 'verification';

  const displayTimezone = useUiStore((s) => s.displayTimezone);

  const [doctorStatusFilter, setDoctorStatusFilter] = React.useState<VerificationStatus | 'all'>(
    'all'
  );
  const [reviewDoctor, setReviewDoctor] = React.useState<DoctorProfileDTO | null>(null);
  const [verificationNotes, setVerificationNotes] = React.useState('');

  const [auditActionInput, setAuditActionInput] = React.useState('');
  const [auditOutcome, setAuditOutcome] = React.useState<'all' | AuditLogDTO['outcome']>('all');
  const [auditLimit, setAuditLimit] = React.useState('50');
  const [viewerPayment, setViewerPayment] = React.useState<PaymentIntentDTO | null>(null);

  const metricsQuery = useAdminMetricsQuery();
  const doctorsQuery = useAdminDoctorsQuery(doctorStatusFilter);
  const paymentsQuery = usePaymentsQuery();
  const auditLogsQuery = useAdminAuditLogsQuery({
    action: auditActionInput.trim() || undefined,
    outcome: auditOutcome === 'all' ? undefined : auditOutcome,
    limit: Number(auditLimit),
  });
  const verifyDoctorMutation = useVerifyDoctorMutation();

  const metrics = metricsQuery.data;
  const doctors = doctorsQuery.data ?? [];
  const auditLogs = auditLogsQuery.data ?? [];
  const payments = paymentsQuery.data ?? [];

  function openReviewModal(doc: DoctorProfileDTO) {
    setReviewDoctor(doc);
    setVerificationNotes(doc.verificationNotes ?? '');
  }

  async function handleVerifyDecision(status: 'verified' | 'rejected') {
    if (!reviewDoctor) return;
    try {
      await verifyDoctorMutation.mutateAsync({
        doctorId: reviewDoctor.id,
        status,
        verificationNotes: verificationNotes.trim() || undefined,
      });
      toast.success(
        status === 'verified'
          ? 'Clinician credentials verified and published'
          : 'Clinician application marked rejected'
      );
      setReviewDoctor(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update verification status.'));
    }
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Admin Command Center
          </h1>
          <p className="text-muted-foreground text-sm">
            Platform telemetry, clinician credential verification, and HIPAA security audit
            inspection.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void metricsQuery.refetch();
            void doctorsQuery.refetch();
            void auditLogsQuery.refetch();
          }}
        >
          <RefreshCw className="size-4" />
          Sync Telemetry
        </Button>
      </div>

      {/* System Metrics KPI Grid */}
      {metricsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : metricsQuery.isError ? (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Unable to load system metrics</AlertTitle>
          <AlertDescription>
            {getApiErrorMessage(metricsQuery.error, 'Check admin permissions and server health.')}
          </AlertDescription>
        </Alert>
      ) : metrics ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader className="pb-1">
              <CardDescription className="flex items-center justify-between">
                <span>Total Registered Patients</span>
                <Users className="text-primary size-4" />
              </CardDescription>
              <CardTitle className="tabular-nums text-2xl">{metrics.totalPatients}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">
              Across {metrics.totalUsers} total platform accounts
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardDescription className="flex items-center justify-between">
                <span>Clinician Verification</span>
                <Stethoscope className="text-primary size-4" />
              </CardDescription>
              <CardTitle className="tabular-nums text-2xl">
                {metrics.verifiedDoctors}{' '}
                <span className="text-muted-foreground text-sm font-normal">
                  / {metrics.totalDoctors} verified
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-2 text-xs">
              <Badge variant={metrics.pendingDoctors > 0 ? 'warning' : 'success'}>
                {metrics.pendingDoctors} pending review
              </Badge>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardDescription className="flex items-center justify-between">
                <span>Appointments by Status</span>
                <Activity className="text-primary size-4" />
              </CardDescription>
              <CardTitle className="tabular-nums text-2xl">
                {metrics.todayAppointments}{' '}
                <span className="text-muted-foreground text-sm font-normal">today</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5 text-xs">
              <Badge variant="warning" className="tabular-nums">
                Pending: {metrics.appointmentsByStatus.pending ?? 0}
              </Badge>
              <Badge variant="info" className="tabular-nums">
                Confirmed: {metrics.appointmentsByStatus.confirmed ?? 0}
              </Badge>
              <Badge variant="success" className="tabular-nums">
                Done: {metrics.appointmentsByStatus.completed ?? 0}
              </Badge>
              <Badge variant="destructive" className="tabular-nums">
                Cancelled: {metrics.appointmentsByStatus.cancelled ?? 0}
              </Badge>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardDescription className="flex items-center justify-between">
                <span>Digital Prescriptions Issued</span>
                <FileText className="text-primary size-4" />
              </CardDescription>
              <CardTitle className="tabular-nums text-2xl">{metrics.totalPrescriptions}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">
              Signed with SHA-256 tamper verification
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardDescription className="flex items-center justify-between">
                <span>Projected Consultation Revenue</span>
                <IndianRupee className="size-4 text-emerald-600 dark:text-emerald-400" />
              </CardDescription>
              <CardTitle className="tabular-nums text-2xl">
                {formatCurrency(metrics.revenueProjected)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">
              Active confirmed & completed encounters
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardDescription className="flex items-center justify-between">
                <span>Security Audit Alerts (24h)</span>
                <ShieldAlert
                  className={
                    metrics.recentAuditFailures > 0
                      ? 'text-destructive size-4'
                      : 'text-emerald-600 size-4 dark:text-emerald-400'
                  }
                />
              </CardDescription>
              <CardTitle className="tabular-nums text-2xl">
                {metrics.recentAuditFailures}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Badge variant={metrics.recentAuditFailures > 0 ? 'destructive' : 'success'}>
                {metrics.recentAuditFailures > 0
                  ? 'Failed / blocked events detected'
                  : 'All authentication checks nominal'}
              </Badge>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Admin Governance Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          setSearchParams(next === 'verification' ? {} : { tab: next });
        }}
        className="gap-4"
      >
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="verification">
            <FileCheck2 className="size-4" />
            Doctor Verification Queue
          </TabsTrigger>
          <TabsTrigger value="audit">
            <ShieldCheck className="size-4" />
            Security &amp; HIPAA Audit Logs
          </TabsTrigger>
          <TabsTrigger value="payments">
            <Receipt className="size-4" />
            PulsePay Ledger ({payments.length})
          </TabsTrigger>
        </TabsList>

        {/* DOCTOR VERIFICATION QUEUE TAB */}
        <TabsContent value="verification" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup
              type="single"
              value={doctorStatusFilter}
              onValueChange={(val) => {
                if (val) setDoctorStatusFilter(val as VerificationStatus | 'all');
              }}
            >
              <ToggleGroupItem value="all" size="sm">
                All Clinicians
              </ToggleGroupItem>
              <ToggleGroupItem value="pending" size="sm">
                Pending
              </ToggleGroupItem>
              <ToggleGroupItem value="verified" size="sm">
                Verified
              </ToggleGroupItem>
              <ToggleGroupItem value="rejected" size="sm">
                Rejected
              </ToggleGroupItem>
            </ToggleGroup>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => doctorsQuery.refetch()}
              disabled={doctorsQuery.isFetching}
            >
              <RefreshCw
                className={doctorsQuery.isFetching ? 'size-3.5 animate-spin' : 'size-3.5'}
              />
              Refresh
            </Button>
          </div>

          {doctorsQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Skeleton className="h-44 w-full rounded-xl" />
              <Skeleton className="h-44 w-full rounded-xl" />
            </div>
          ) : doctorsQuery.isError ? (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Unable to load doctor verification queue</AlertTitle>
              <AlertDescription>
                {getApiErrorMessage(doctorsQuery.error, 'Please retry.')}
              </AlertDescription>
            </Alert>
          ) : doctors.length === 0 ? (
            <Empty className="py-12">
              <EmptyHeader>
                <EmptyMedia>
                  <ShieldCheck />
                </EmptyMedia>
                <EmptyTitle>No clinicians in this queue</EmptyTitle>
                <EmptyDescription>
                  Switch the verification filter above to inspect verified or rejected physicians.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {doctors.map((doc) => {
                const docName = doc.user?.fullName
                  ? `Dr. ${doc.user.fullName.replace(/^Dr\.?\s*/i, '')}`
                  : 'Clinician Applicant';

                return (
                  <Card key={doc.id} className="justify-between">
                    <CardHeader className="flex flex-row items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <Avatar className="size-11 border">
                          {doc.user?.avatarUrl && (
                            <AvatarImage src={doc.user.avatarUrl} alt={docName} />
                          )}
                          <AvatarFallback>{getInitials(docName)}</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col gap-0.5">
                          <CardTitle className="text-base">{docName}</CardTitle>
                          <CardDescription>{doc.user?.email}</CardDescription>
                          <span className="text-primary text-xs font-semibold">
                            {doc.specialty}
                          </span>
                        </div>
                      </div>
                      <VerificationStatusBadge status={doc.verificationStatus} />
                    </CardHeader>

                    <CardContent className="flex flex-col gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          License: {doc.licenseNumber}
                        </Badge>
                        <Badge variant="secondary" className="tabular-nums">
                          {doc.yearsOfExperience} yrs exp
                        </Badge>
                        <Badge variant="secondary" className="tabular-nums">
                          {formatCurrency(doc.consultationFee, doc.currency)}
                        </Badge>
                      </div>

                      <div className="text-muted-foreground flex items-center gap-1.5">
                        <MapPin className="size-3.5 shrink-0" />
                        <span className="truncate">{doc.clinicAddress}</span>
                      </div>

                      {doc.verificationNotes && (
                        <p className="bg-muted/40 rounded-md border px-2.5 py-1.5 text-xs">
                          <span className="font-semibold">Review notes: </span>
                          {doc.verificationNotes}
                        </p>
                      )}
                    </CardContent>

                    <CardFooter>
                      <Button
                        type="button"
                        variant={doc.verificationStatus === 'pending' ? 'default' : 'outline'}
                        size="sm"
                        className="w-full"
                        onClick={() => openReviewModal(doc)}
                      >
                        <FileCheck2 className="size-4" />
                        Review Credentials
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* SECURITY & HIPAA AUDIT LOGS TAB */}
        <TabsContent value="audit" className="flex flex-col gap-4">
          <Card>
            <CardContent className="pt-1">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 sm:items-end">
                <Field className="sm:col-span-2">
                  <FieldLabel htmlFor="audit-action-filter">Action Filter</FieldLabel>
                  <div className="relative">
                    <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                    <Input
                      id="audit-action-filter"
                      value={auditActionInput}
                      onChange={(e) => setAuditActionInput(e.target.value)}
                      placeholder="e.g., auth.login, prescription.issued, appointment"
                      className="pl-9"
                    />
                  </div>
                </Field>

                <Field>
                  <FieldLabel htmlFor="audit-outcome-filter">Outcome</FieldLabel>
                  <Select
                    value={auditOutcome}
                    onValueChange={(v) => setAuditOutcome(v as typeof auditOutcome)}
                  >
                    <SelectTrigger id="audit-outcome-filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="all">All Outcomes</SelectItem>
                        <SelectItem value="success">Success</SelectItem>
                        <SelectItem value="failure">Failure</SelectItem>
                        <SelectItem value="blocked">Blocked</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Field>
                  <FieldLabel htmlFor="audit-limit-filter">Row Limit</FieldLabel>
                  <Select value={auditLimit} onValueChange={setAuditLimit}>
                    <SelectTrigger id="audit-limit-filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="50">Latest 50</SelectItem>
                        <SelectItem value="100">Latest 100</SelectItem>
                        <SelectItem value="200">Latest 200</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Immutable Audit Trail</CardTitle>
              <CardDescription>
                Timestamps converted to <span className="font-medium">{displayTimezone}</span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              {auditLogsQuery.isLoading ? (
                <div className="flex flex-col gap-2">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-10 w-full" />
                  ))}
                </div>
              ) : auditLogsQuery.isError ? (
                <Alert variant="destructive">
                  <AlertTriangle className="size-4" />
                  <AlertTitle>Unable to load audit logs</AlertTitle>
                  <AlertDescription>
                    {getApiErrorMessage(auditLogsQuery.error, 'Please retry.')}
                  </AlertDescription>
                </Alert>
              ) : auditLogs.length === 0 ? (
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyMedia>
                      <ShieldCheck />
                    </EmptyMedia>
                    <EmptyTitle>No audit entries match</EmptyTitle>
                    <EmptyDescription>
                      Clear the action or outcome filters to inspect recent security events.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Actor</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Resource</TableHead>
                      <TableHead>Outcome</TableHead>
                      <TableHead>IP Address</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="tabular-nums text-xs">
                          {formatFullDateTimeInTimezone(log.createdAt, displayTimezone)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="capitalize text-[10px]">
                              {log.actorRole}
                            </Badge>
                            <span className="max-w-[180px] truncate text-xs">
                              {log.actorEmail || log.actorId || 'System'}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs font-medium">
                          {log.action}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span>{log.resourceType}</span>
                          {log.resourceId && (
                            <span className="text-muted-foreground ml-1 font-mono text-[11px]">
                              #{log.resourceId.slice(-6)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <AuditOutcomeBadge outcome={log.outcome} />
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono text-xs">
                          {log.ipAddress || '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* PULSEPAY GATEWAY LEDGER TAB */}
        <TabsContent value="payments" className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Settled Volume (INR)</CardDescription>
                <CardTitle className="tabular-nums text-2xl">
                  {formatCurrency(
                    payments
                      .filter((p) => p.status === 'succeeded')
                      .reduce((sum, p) => sum + p.amount, 0),
                    'INR'
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
                <span>{payments.filter((p) => p.status === 'succeeded').length} succeeded payments</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                  Platform Fee (12%):{' '}
                  {formatCurrency(
                    payments
                      .filter((p) => p.status === 'succeeded')
                      .reduce(
                        (sum, p) => sum + (p.platformFeeAmount ?? Math.round(p.amount * 0.12)),
                        0
                      ),
                    'INR'
                  )}
                </span>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Auto-Refunded Volume</CardDescription>
                <CardTitle className="tabular-nums text-2xl">
                  {formatCurrency(
                    payments
                      .filter((p) => p.status === 'refunded')
                      .reduce((sum, p) => sum + (p.refundAmount ?? p.amount), 0),
                    'INR'
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs">
                {payments.filter((p) => p.status === 'refunded').length} refunded cancellations
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Payment Methods</CardDescription>
                <CardTitle className="text-base">UPI · Cards · NetBank · Wallets</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5 text-xs">
                {(['upi_qr', 'upi_id', 'card', 'netbanking', 'wallet'] as const).map((m) => (
                  <Badge key={m} variant="secondary" className="uppercase text-[10px]">
                    {m.replace('_', ' ')}:{' '}
                    {payments.filter((p) => p.paymentMethodType === m).length}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">PulsePay Gateway Transactions</CardTitle>
              <CardDescription>
                Self-hosted INR transactions, HMAC webhook events, and invoice PDFs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {paymentsQuery.isLoading ? (
                <Skeleton className="h-40 w-full" />
              ) : payments.length === 0 ? (
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyMedia>
                      <Receipt />
                    </EmptyMedia>
                    <EmptyTitle>No transactions recorded yet</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Intent / Receipt</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Clinician</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Invoice</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map((pi) => (
                      <TableRow key={pi.id}>
                        <TableCell className="font-mono text-xs">
                          <div>{pi.receiptNumber || pi.intentId}</div>
                          <div className="text-muted-foreground text-[11px]">
                            {pi.transactionReference || '—'}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">{pi.patientName || pi.patientId}</TableCell>
                        <TableCell className="text-xs">{pi.doctorName || pi.doctorId}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="uppercase text-[10px]">
                            {pi.paymentMethodType?.replace('_', ' ') || 'Pending'}
                          </Badge>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          <div className="font-semibold">
                            {formatCurrency(pi.amount, pi.currency)}
                          </div>
                          {pi.status === 'succeeded' && pi.platformFeeAmount !== undefined && (
                            <div className="text-muted-foreground text-[11px]">
                              Fee: {formatCurrency(pi.platformFeeAmount, pi.currency)} · Doc:{' '}
                              {formatCurrency(pi.doctorNetAmount ?? pi.amount, pi.currency)}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              pi.status === 'succeeded'
                                ? 'success'
                                : pi.status === 'refunded'
                                  ? 'warning'
                                  : pi.status === 'failed'
                                    ? 'destructive'
                                    : 'secondary'
                            }
                            className="capitalize"
                          >
                            {pi.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {(pi.status === 'succeeded' || pi.status === 'refunded') && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setViewerPayment(pi)}
                            >
                              Receipt PDF
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Credential Verification Review Dialog */}
      <Dialog
        open={Boolean(reviewDoctor)}
        onOpenChange={(open) => {
          if (!open) setReviewDoctor(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Review Clinician Credentials</DialogTitle>
            <DialogDescription>
              Approve verified clinicians for public discovery or reject incomplete applications.
            </DialogDescription>
          </DialogHeader>

          {reviewDoctor && (
            <div className="flex flex-col gap-4">
              <div className="bg-muted/35 flex flex-col gap-2 rounded-xl border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-base font-bold">
                      {reviewDoctor.user?.fullName ?? 'Applicant'}
                    </span>
                    <span className="text-primary text-xs font-semibold">
                      {reviewDoctor.specialty}
                    </span>
                  </div>
                  <VerificationStatusBadge status={reviewDoctor.verificationStatus} />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline" className="font-mono">
                    License: {reviewDoctor.licenseNumber}
                  </Badge>
                  {reviewDoctor.qualifications.map((q) => (
                    <Badge key={q} variant="secondary">
                      <GraduationCap className="size-3" />
                      {q}
                    </Badge>
                  ))}
                </div>

                <p className="text-muted-foreground text-xs leading-relaxed">
                  {reviewDoctor.bio || 'No biography provided.'}
                </p>

                <span className="text-muted-foreground text-xs">
                  Clinic: {reviewDoctor.clinicAddress} ({reviewDoctor.timezone})
                </span>
              </div>

              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="admin-verify-notes">Verification Notes</FieldLabel>
                  <Textarea
                    id="admin-verify-notes"
                    value={verificationNotes}
                    onChange={(e) => setVerificationNotes(e.target.value)}
                    placeholder="Board certification verified via state medical registry..."
                  />
                </Field>
              </FieldGroup>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={verifyDoctorMutation.isPending}
              onClick={() => handleVerifyDecision('rejected')}
            >
              {verifyDoctorMutation.isPending ? (
                <Spinner />
              ) : (
                <XCircle className="size-4" />
              )}
              Reject Application
            </Button>
            <Button
              type="button"
              disabled={verifyDoctorMutation.isPending}
              onClick={() => handleVerifyDecision('verified')}
            >
              {verifyDoctorMutation.isPending ? (
                <>
                  <Spinner />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4" />
                  Approve & Verify
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
