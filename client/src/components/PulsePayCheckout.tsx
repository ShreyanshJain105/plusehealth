import * as React from 'react';
import {
  AlertTriangle,
  Building,
  CheckCircle2,
  Copy,
  CreditCard,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { PulsePayQrCode } from '@/components/PulsePayQrCode';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useConfirmPaymentIntentMutation } from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage } from '@/lib/api';
import { cn, formatCurrency } from '@/lib/utils';
import type { PaymentIntentDTO, PaymentMethodType } from '@/types/contracts';

interface PulsePayCheckoutProps {
  intent: PaymentIntentDTO;
  onPaymentSucceeded: (paidIntent: PaymentIntentDTO) => void;
  disabled?: boolean;
}

const NETBANKING_BANKS = [
  { code: 'HDFC', name: 'HDFC Bank' },
  { code: 'ICICI', name: 'ICICI Bank' },
  { code: 'SBI', name: 'State Bank of India' },
  { code: 'AXIS', name: 'Axis Bank' },
  { code: 'KOTAK', name: 'Kotak Mahindra' },
  { code: 'YES', name: 'Yes Bank' },
] as const;

const WALLET_PROVIDERS = [
  'PhonePe Wallet',
  'Amazon Pay',
  'Paytm Wallet',
  'PulsePay Credits',
] as const;

function detectBrandClient(digits: string): 'Visa' | 'Mastercard' | 'RuPay' | 'Amex' | 'Card' {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

function luhnCheckClient(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number(digits[i]);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function formatCardInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function PulsePayCheckout({
  intent,
  onPaymentSucceeded,
  disabled = false,
}: PulsePayCheckoutProps) {
  const confirmMutation = useConfirmPaymentIntentMutation();

  const [method, setMethod] = React.useState<PaymentMethodType>('upi_qr');
  const [upiId, setUpiId] = React.useState('maya@okicici');
  const [cardNumber, setCardNumber] = React.useState('4111 1111 1111 1111');
  const [expMonth, setExpMonth] = React.useState('12');
  const [expYear, setExpYear] = React.useState('2029');
  const [cvv, setCvv] = React.useState('424');
  const [cardholderName, setCardholderName] = React.useState('Maya Lin');
  const [bankCode, setBankCode] = React.useState('HDFC');
  const [walletProvider, setWalletProvider] = React.useState<string>('PhonePe Wallet');
  const [simulateOutcome, setSimulateOutcome] = React.useState<'succeed' | 'fail'>('succeed');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const digits = cardNumber.replace(/\D/g, '');
  const brand = detectBrandClient(digits);
  const luhnValid = luhnCheckClient(digits);

  async function handleCopyUpiHandle() {
    const handle = intent.paymentMethodDetails?.upiHandle || 'pulsehealth@pulsepay';
    try {
      await navigator.clipboard.writeText(handle);
      toast.success(`Copied UPI handle ${handle}`);
    } catch {
      toast.error('Unable to copy UPI handle');
    }
  }

  async function handleAuthorizePayment() {
    setErrorMsg(null);
    try {
      const result = await confirmMutation.mutateAsync({
        intentId: intent.intentId,
        clientSecret: intent.clientSecret,
        paymentMethodType: method,
        simulateOutcome,
        ...(method === 'upi_id' ? { upiId } : {}),
        ...(method === 'card'
          ? {
              card: {
                cardNumber: digits,
                expMonth,
                expYear,
                cvv,
                cardholderName,
              },
            }
          : {}),
        ...(method === 'netbanking' ? { netbanking: { bankCode } } : {}),
        ...(method === 'wallet' ? { wallet: { walletProvider } } : {}),
      });
      toast.success(`Payment authorized (${result.transactionReference})`);
      onPaymentSucceeded(result);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Payment declined by PulsePay gateway.');
      setErrorMsg(msg);
      toast.error(msg);
    }
  }

  if (intent.status === 'succeeded') {
    return (
      <Alert variant="success">
        <CheckCircle2 className="size-4" />
        <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>PulsePay Payment Settled</span>
          <Badge variant="success" className="font-mono text-[11px]">
            {intent.receiptNumber}
          </Badge>
        </AlertTitle>
        <AlertDescription className="flex flex-col gap-1 text-xs">
          <span>
            Paid {formatCurrency(intent.amount, intent.currency)} via{' '}
            <span className="font-semibold uppercase">
              {intent.paymentMethodType?.replace('_', ' ')}
            </span>{' '}
            · Ref <span className="font-mono">{intent.transactionReference}</span>
          </span>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="bg-card flex flex-col gap-4 rounded-2xl border p-4 shadow-xs">
      {/* PulsePay Gateway Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div className="flex items-center gap-2">
          <div className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg">
            <Lock className="size-4" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight">PulsePay Checkout</span>
              <Badge variant="info" className="text-[10px]">
                In-House INR Gateway
              </Badge>
            </div>
            <span className="text-muted-foreground font-mono text-[11px]">{intent.intentId}</span>
          </div>
        </div>

        <div className="flex flex-col items-end">
          <span className="tabular-nums text-lg font-extrabold">
            {formatCurrency(intent.amount, intent.currency)}
          </span>
          <span className="text-muted-foreground text-[11px]">Zero convenience fee</span>
        </div>
      </div>

      {errorMsg && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Payment Authorization Failed</AlertTitle>
          <AlertDescription>{errorMsg}</AlertDescription>
        </Alert>
      )}

      {/* Payment Method Tabs */}
      <Tabs
        value={method}
        onValueChange={(val) => {
          setMethod(val as PaymentMethodType);
          setErrorMsg(null);
        }}
        className="gap-3"
      >
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 p-1 sm:grid-cols-5">
          <TabsTrigger value="upi_qr" className="px-2 py-1.5 text-xs">
            <QrCode className="size-3.5" />
            UPI QR
          </TabsTrigger>
          <TabsTrigger value="upi_id" className="px-2 py-1.5 text-xs">
            <Smartphone className="size-3.5" />
            UPI ID
          </TabsTrigger>
          <TabsTrigger value="card" className="px-2 py-1.5 text-xs">
            <CreditCard className="size-3.5" />
            Cards
          </TabsTrigger>
          <TabsTrigger value="netbanking" className="px-2 py-1.5 text-xs">
            <Building className="size-3.5" />
            NetBank
          </TabsTrigger>
          <TabsTrigger value="wallet" className="px-2 py-1.5 text-xs">
            <Wallet className="size-3.5" />
            Wallets
          </TabsTrigger>
        </TabsList>

        {/* 1. UPI QR SCANNER */}
        <TabsContent value="upi_qr" className="flex flex-col items-center gap-3 pt-1">
          {intent.paymentMethodDetails?.qrPayload && (
            <PulsePayQrCode payload={intent.paymentMethodDetails.qrPayload} sizePx={176} />
          )}
          <div className="flex flex-col items-center gap-1.5 text-center">
            <span className="text-xs font-semibold">
              Scan with Google Pay, PhonePe, Paytm, or BHIM
            </span>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <Badge variant="secondary">GPay</Badge>
              <Badge variant="secondary">PhonePe</Badge>
              <Badge variant="secondary">Paytm</Badge>
              <Badge variant="secondary">BHIM UPI</Badge>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <Badge variant="outline" className="font-mono text-[11px]">
                {intent.paymentMethodDetails?.upiHandle || 'pulsehealth@pulsepay'}
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={handleCopyUpiHandle}
              >
                <Copy className="size-3" />
                Copy
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* 2. UPI ID / VPA */}
        <TabsContent value="upi_id" className="flex flex-col gap-3 pt-1">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="pp-upi-id">Enter your UPI ID / VPA</FieldLabel>
              <Input
                id="pp-upi-id"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@okicici"
                className="font-mono"
              />
              <FieldDescription>
                Tip: Prefix with <span className="font-mono">fail@okicici</span> to test UPI collect failure.
              </FieldDescription>
            </Field>
          </FieldGroup>
          <div className="flex flex-wrap gap-1.5">
            {['@okicici', '@ybl', '@paytm', '@oksbi'].map((suffix) => {
              const baseName = (upiId.split('@')[0] || 'maya').replace(/[^a-z0-9._-]/gi, '');
              return (
                <Button
                  key={suffix}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs font-mono"
                  onClick={() => setUpiId(`${baseName}${suffix}`)}
                >
                  {suffix}
                </Button>
              );
            })}
          </div>
        </TabsContent>

        {/* 3. CREDIT / DEBIT CARDS */}
        <TabsContent value="card" className="flex flex-col gap-3 pt-1">
          {/* Interactive Virtual Card Preview */}
          <div className="bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex flex-col justify-between gap-4 rounded-xl border border-white/10 p-4 text-white shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-teal-200">PulsePay Secure Card</span>
              <Badge variant="outline" className="border-white/25 bg-white/10 text-white">
                {brand}
              </Badge>
            </div>
            <div className="font-mono text-base tracking-widest tabular-nums sm:text-lg">
              {cardNumber || '•••• •••• •••• ••••'}
            </div>
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="truncate uppercase">{cardholderName || 'CARDHOLDER NAME'}</span>
              <span className="font-mono tabular-nums">
                {expMonth.padStart(2, '0')}/{expYear.slice(-2)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground text-[11px] font-medium">Quick test cards:</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[11px]"
              onClick={() => {
                setCardNumber('4111 1111 1111 1111');
                setSimulateOutcome('succeed');
              }}
            >
              Visa (Pass)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[11px]"
              onClick={() => {
                setCardNumber('6070 9810 0000 0009');
                setSimulateOutcome('succeed');
              }}
            >
              RuPay
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[11px]"
              onClick={() => {
                setCardNumber('5500 0000 0000 0004');
                setSimulateOutcome('succeed');
              }}
            >
              Mastercard
            </Button>
          </div>

          <FieldGroup>
            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="pp-card-num">Card Number</FieldLabel>
                {digits.length >= 13 && (
                  <Badge variant={luhnValid ? 'success' : 'destructive'} className="text-[10px]">
                    {luhnValid ? `${brand} · Luhn Valid` : 'Invalid Card Number'}
                  </Badge>
                )}
              </div>
              <Input
                id="pp-card-num"
                inputMode="numeric"
                value={cardNumber}
                onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                placeholder="4111 1111 1111 1111"
                className="font-mono"
              />
            </Field>

            <div className="grid grid-cols-3 gap-2.5">
              <Field>
                <FieldLabel htmlFor="pp-exp-m">Month</FieldLabel>
                <Input
                  id="pp-exp-m"
                  inputMode="numeric"
                  maxLength={2}
                  value={expMonth}
                  onChange={(e) => setExpMonth(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  placeholder="12"
                  className="font-mono"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="pp-exp-y">Year</FieldLabel>
                <Input
                  id="pp-exp-y"
                  inputMode="numeric"
                  maxLength={4}
                  value={expYear}
                  onChange={(e) => setExpYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="2029"
                  className="font-mono"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="pp-cvv">CVV</FieldLabel>
                <Input
                  id="pp-cvv"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="424"
                  className="font-mono"
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="pp-card-name">Cardholder Name</FieldLabel>
              <Input
                id="pp-card-name"
                value={cardholderName}
                onChange={(e) => setCardholderName(e.target.value)}
                placeholder="Maya Lin"
              />
            </Field>
          </FieldGroup>
        </TabsContent>

        {/* 4. NET BANKING */}
        <TabsContent value="netbanking" className="flex flex-col gap-3 pt-1">
          <span className="text-xs font-medium text-muted-foreground">
            Select your Indian NetBanking bank:
          </span>
          <div className="grid grid-cols-2 gap-2">
            {NETBANKING_BANKS.map((bank) => {
              const selected = bankCode === bank.code;
              return (
                <button
                  key={bank.code}
                  type="button"
                  onClick={() => setBankCode(bank.code)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition-all',
                    selected
                      ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                      : 'hover:bg-muted/50'
                  )}
                >
                  <Building className="text-primary size-4 shrink-0" />
                  <span className="truncate">{bank.name}</span>
                </button>
              );
            })}
          </div>
        </TabsContent>

        {/* 5. WALLETS */}
        <TabsContent value="wallet" className="flex flex-col gap-3 pt-1">
          <span className="text-xs font-medium text-muted-foreground">
            Select wallet / instant pay:
          </span>
          <div className="grid grid-cols-2 gap-2">
            {WALLET_PROVIDERS.map((provider) => {
              const selected = walletProvider === provider;
              return (
                <button
                  key={provider}
                  type="button"
                  onClick={() => setWalletProvider(provider)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition-all',
                    selected
                      ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                      : 'hover:bg-muted/50'
                  )}
                >
                  <Wallet className="text-primary size-4 shrink-0" />
                  <span className="truncate">{provider}</span>
                </button>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Sandbox Gateway Outcome Toggle */}
      <div className="bg-muted/35 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
        <span className="text-muted-foreground flex items-center gap-1.5">
          <ShieldCheck className="text-primary size-3.5" />
          Sandbox Simulator:
        </span>
        <ToggleGroup
          type="single"
          value={simulateOutcome}
          onValueChange={(v) => {
            if (v === 'succeed' || v === 'fail') setSimulateOutcome(v);
          }}
        >
          <ToggleGroupItem value="succeed" size="sm" className="h-7 px-2.5 text-[11px]">
            Approve
          </ToggleGroupItem>
          <ToggleGroupItem value="fail" size="sm" className="h-7 px-2.5 text-[11px]">
            Simulate Decline
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <Button
        type="button"
        disabled={disabled || confirmMutation.isPending}
        onClick={handleAuthorizePayment}
        className="w-full"
      >
        {confirmMutation.isPending ? (
          <>
            <Spinner />
            Authorizing with PulsePay...
          </>
        ) : (
          <>
            <Lock className="size-4" />
            {method === 'upi_qr'
              ? `Verify QR Scan & Pay ${formatCurrency(intent.amount, intent.currency)}`
              : `Pay ${formatCurrency(intent.amount, intent.currency)} Securely`}
          </>
        )}
      </Button>
    </div>
  );
}
