import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCircle2,
  UserCog,
} from 'lucide-react';
import { toast } from 'sonner';
import { VerificationStatusBadge } from '@/components/StatusBadge';
import { UserAvatar } from '@/components/UserAvatar';
import { AVATAR_PRESETS } from '@/lib/avatarPresets';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  useActiveSessionsQuery,
  useChangePasswordMutation,
  useForgotPasswordMutation,
  useLogoutOtherSessionsMutation,
  useResetPasswordMutation,
  useUpdateAccountProfileMutation,
  useUpdateDoctorProfileMutation,
  useUpdatePatientProfileMutation,
} from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage } from '@/lib/api';
import { formatFullDateTimeInTimezone } from '@/lib/date';
import { COMMON_TIMEZONES, cn, getBrowserTimezone } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type { PatientProfileDTO } from '@/types/contracts';

function evaluatePasswordStrength(pwd: string): {
  score: number;
  label: string;
  checks: Array<{ label: string; met: boolean }>;
} {
  const checks = [
    { label: '8+ characters', met: pwd.length >= 8 },
    { label: 'Uppercase letter', met: /[A-Z]/.test(pwd) },
    { label: 'Lowercase letter', met: /[a-z]/.test(pwd) },
    { label: 'Number', met: /\d/.test(pwd) },
    { label: 'Symbol (!@#$...)', met: /[^A-Za-z0-9]/.test(pwd) },
  ];
  const score = checks.filter((c) => c.met).length;
  const label =
    score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : score === 4 ? 'Strong' : 'Enterprise';
  return { score, label, checks };
}

export function ProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const activeTab =
    initialTab === 'security' || initialTab === 'sessions' || initialTab === 'role'
      ? initialTab
      : 'account';

  const user = useAuthStore((s) => s.user);
  const doctorProfile = useAuthStore((s) => s.doctorProfile);
  const patientProfile = useAuthStore((s) => s.patientProfile);
  const displayTimezone = useUiStore((s) => s.displayTimezone);
  const setDisplayTimezone = useUiStore((s) => s.setDisplayTimezone);

  const updateAccountMutation = useUpdateAccountProfileMutation();
  const changePasswordMutation = useChangePasswordMutation();
  const forgotMutation = useForgotPasswordMutation();
  const resetPasswordMutation = useResetPasswordMutation();
  const sessionsQuery = useActiveSessionsQuery(Boolean(user));
  const logoutOthersMutation = useLogoutOtherSessionsMutation();
  const updatePatientMutation = useUpdatePatientProfileMutation();
  const updateDoctorMutation = useUpdateDoctorProfileMutation();

  // Personal account state
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [timezone, setTimezone] = React.useState(() => getBrowserTimezone());
  const [avatarUrl, setAvatarUrl] = React.useState('');

  // Change password state
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showCurrentPwd, setShowCurrentPwd] = React.useState(false);
  const [showNewPwd, setShowNewPwd] = React.useState(false);

  // Token-based password reset state
  const [resetToken, setResetToken] = React.useState('');
  const [tokenNewPassword, setTokenNewPassword] = React.useState('');
  const [tokenPreview, setTokenPreview] = React.useState<string | null>(null);

  // Patient clinical profile state
  const [dateOfBirth, setDateOfBirth] = React.useState('1992-01-01');
  const [gender, setGender] = React.useState<PatientProfileDTO['gender']>('prefer-not-to-say');
  const [bloodGroup, setBloodGroup] = React.useState<PatientProfileDTO['bloodGroup']>('Unknown');
  const [allergiesRaw, setAllergiesRaw] = React.useState('');
  const [conditionsRaw, setConditionsRaw] = React.useState('');
  const [medsRaw, setMedsRaw] = React.useState('');
  const [insuranceProvider, setInsuranceProvider] = React.useState('');
  const [insurancePolicyNumber, setInsurancePolicyNumber] = React.useState('');
  const [emergencyName, setEmergencyName] = React.useState('');
  const [emergencyRelationship, setEmergencyRelationship] = React.useState('');
  const [emergencyPhone, setEmergencyPhone] = React.useState('');

  // Doctor practice state
  const [specialty, setSpecialty] = React.useState('');
  const [subSpecialtiesRaw, setSubSpecialtiesRaw] = React.useState('');
  const [qualificationsRaw, setQualificationsRaw] = React.useState('');
  const [yearsOfExperience, setYearsOfExperience] = React.useState('5');
  const [consultationFee, setConsultationFee] = React.useState('999');
  const [clinicAddress, setClinicAddress] = React.useState('');
  const [languagesRaw, setLanguagesRaw] = React.useState('English');
  const [bio, setBio] = React.useState('');

  React.useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName);
    setLastName(user.lastName);
    setPhone(user.phone ?? '');
    setTimezone(user.timezone || getBrowserTimezone());
    setAvatarUrl(user.avatarUrl ?? '');
  }, [user]);

  React.useEffect(() => {
    if (!patientProfile) return;
    setDateOfBirth(patientProfile.dateOfBirth || '1992-01-01');
    setGender(patientProfile.gender || 'prefer-not-to-say');
    setBloodGroup(patientProfile.bloodGroup || 'Unknown');
    setAllergiesRaw((patientProfile.allergies ?? []).join(', '));
    setConditionsRaw((patientProfile.chronicConditions ?? []).join(', '));
    setMedsRaw((patientProfile.currentMedications ?? []).join(', '));
    setInsuranceProvider(patientProfile.insuranceProvider ?? '');
    setInsurancePolicyNumber(patientProfile.insurancePolicyNumber ?? '');
    setEmergencyName(patientProfile.emergencyContact?.name ?? '');
    setEmergencyRelationship(patientProfile.emergencyContact?.relationship ?? '');
    setEmergencyPhone(patientProfile.emergencyContact?.phone ?? '');
  }, [patientProfile]);

  React.useEffect(() => {
    if (!doctorProfile) return;
    setSpecialty(doctorProfile.specialty);
    setSubSpecialtiesRaw((doctorProfile.subSpecialties ?? []).join(', '));
    setQualificationsRaw((doctorProfile.qualifications ?? []).join(', '));
    setYearsOfExperience(String(doctorProfile.yearsOfExperience));
    setConsultationFee(String(doctorProfile.consultationFee));
    setClinicAddress(doctorProfile.clinicAddress);
    setLanguagesRaw((doctorProfile.languages ?? []).join(', '));
    setBio(doctorProfile.bio ?? '');
  }, [doctorProfile]);

  if (!user) return null;

  const strength = evaluatePasswordStrength(newPassword);
  const browserTz = getBrowserTimezone();
  const hasBrowserTz = COMMON_TIMEZONES.some((t) => t.value === browserTz);

  async function handleSaveAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await updateAccountMutation.mutateAsync({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        timezone,
        avatarUrl: avatarUrl.trim(),
      });
      setDisplayTimezone(timezone);
      toast.success('Profile details and icon saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update profile details.'));
    }
  }

  async function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated and other sessions revoked');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update password.'));
    }
  }

  async function handleRequestResetToken() {
    if (!user) return;
    try {
      const res = await forgotMutation.mutateAsync({ email: user.email });
      if (res.resetTokenPreview) {
        setTokenPreview(res.resetTokenPreview);
        setResetToken(res.resetTokenPreview);
      }
      toast.success('Recovery reset token issued');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to generate reset token.'));
    }
  }

  async function handleConfirmTokenReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (tokenNewPassword.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }
    try {
      await resetPasswordMutation.mutateAsync({
        token: resetToken.trim(),
        newPassword: tokenNewPassword,
      });
      setResetToken('');
      setTokenNewPassword('');
      setTokenPreview(null);
      toast.success('Password reset cleanly via recovery token');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Invalid or expired reset token.'));
    }
  }

  async function handleLogoutOtherSessions() {
    try {
      const res = await logoutOthersMutation.mutateAsync();
      toast.success(
        res.revokedCount > 0
          ? `Signed out ${res.revokedCount} other session(s)`
          : 'No other active sessions found'
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to revoke sessions.'));
    }
  }

  async function handleSavePatientDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parseCsv = (val: string) =>
      val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    try {
      const hasEmergency =
        emergencyName.trim() || emergencyRelationship.trim() || emergencyPhone.trim();
      await updatePatientMutation.mutateAsync({
        dateOfBirth,
        gender,
        bloodGroup,
        allergies: parseCsv(allergiesRaw),
        chronicConditions: parseCsv(conditionsRaw),
        currentMedications: parseCsv(medsRaw),
        insuranceProvider: insuranceProvider.trim() || undefined,
        insurancePolicyNumber: insurancePolicyNumber.trim() || undefined,
        emergencyContact: hasEmergency
          ? {
              name: emergencyName.trim() || 'Primary Contact',
              relationship: emergencyRelationship.trim() || 'Family',
              phone: emergencyPhone.trim() || '',
            }
          : undefined,
      });
      toast.success('Clinical health profile saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update clinical health profile.'));
    }
  }

  async function handleSaveDoctorDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parseCsv = (val: string) =>
      val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    try {
      await updateDoctorMutation.mutateAsync({
        specialty: specialty.trim(),
        subSpecialties: parseCsv(subSpecialtiesRaw),
        qualifications: parseCsv(qualificationsRaw),
        yearsOfExperience: Number(yearsOfExperience),
        consultationFee: Number(consultationFee),
        clinicAddress: clinicAddress.trim(),
        languages: parseCsv(languagesRaw),
        bio: bio.trim(),
      });
      toast.success('Clinician practice details updated');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update practice profile.'));
    }
  }

  const portalPath =
    user.role === 'doctor' ? '/doctor' : user.role === 'admin' ? '/admin' : '/patient';

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Profile Identity Summary Banner */}
      <Card className="bg-gradient-to-br from-primary/8 via-card to-card">
        <CardContent className="flex flex-col gap-4 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <UserAvatar
              name={user.fullName}
              avatarUrl={avatarUrl || user.avatarUrl}
              className="size-16 border-2 border-primary/30 shadow-sm sm:size-20"
              fallbackClassName="text-lg"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">
                  {user.fullName}
                </h1>
                <Badge variant="info" className="capitalize">
                  {user.role}
                </Badge>
                {doctorProfile && (
                  <VerificationStatusBadge status={doctorProfile.verificationStatus} />
                )}
              </div>
              <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="flex items-center gap-1">
                  <Mail className="size-3.5" />
                  {user.email}
                </span>
                {user.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="size-3.5" />
                    {user.phone}
                  </span>
                )}
              </div>
              <span className="text-muted-foreground text-[11px]">
                Timezone: <span className="font-mono">{user.timezone}</span>
                {user.lastLoginAt
                  ? ` · Last login: ${formatFullDateTimeInTimezone(user.lastLoginAt, displayTimezone)}`
                  : ''}
              </span>
            </div>
          </div>

          <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
            <Link to={portalPath}>
              {user.role === 'doctor'
                ? 'Open Doctor Station'
                : user.role === 'admin'
                  ? 'Open Admin Center'
                  : 'Open Patient Portal'}
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Profile Management Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          setSearchParams(next === 'account' ? {} : { tab: next });
        }}
        className="gap-4"
      >
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="account">
            <UserCircle2 className="size-4" />
            Personal &amp; Icon
          </TabsTrigger>
          <TabsTrigger value="security">
            <KeyRound className="size-4" />
            Password &amp; Reset
          </TabsTrigger>
          <TabsTrigger value="sessions">
            <Laptop className="size-4" />
            Active Sessions
          </TabsTrigger>
          <TabsTrigger value="role">
            {user.role === 'doctor' ? (
              <Stethoscope className="size-4" />
            ) : (
              <UserCog className="size-4" />
            )}
            {user.role === 'doctor'
              ? 'Practice Details'
              : user.role === 'admin'
                ? 'Governance'
                : 'Clinical Health'}
          </TabsTrigger>
        </TabsList>

        {/* PERSONAL INFO & PROFILE ICON TAB */}
        <TabsContent value="account">
          <Card>
            <CardHeader>
              <CardTitle>Personal Details &amp; Profile Icon</CardTitle>
              <CardDescription>
                Customize your display name, contact number, timezone, and clinical avatar badge.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveAccount} className="flex flex-col gap-6">
                <FieldSet>
                  <FieldLegend className="flex items-center gap-1.5">
                    <Sparkles className="text-primary size-4" />
                    Choose Your Profile Icon
                  </FieldLegend>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    {AVATAR_PRESETS.map((preset) => {
                      const PresetIcon = preset.icon;
                      const selected = avatarUrl === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAvatarUrl(preset.id)}
                          aria-pressed={selected}
                          className={cn(
                            'flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            selected
                              ? 'border-primary bg-primary/8 ring-2 ring-primary/30'
                              : 'hover:bg-muted/50'
                          )}
                        >
                          <div
                            className={cn(
                              'flex size-10 items-center justify-center rounded-full shadow-xs',
                              preset.bgClass
                            )}
                          >
                            <PresetIcon className="size-5" />
                          </div>
                          <span className="text-xs font-medium">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-12 sm:items-end">
                    <Field className="sm:col-span-9">
                      <FieldLabel htmlFor="prof-avatar-url">Custom Photo URL or Preset ID</FieldLabel>
                      <Input
                        id="prof-avatar-url"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        placeholder="https://... or select an icon preset above"
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setAvatarUrl('')}
                      className="sm:col-span-3"
                    >
                      Use Initials
                    </Button>
                  </div>
                </FieldSet>

                <FieldGroup>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="acc-first">First Name</FieldLabel>
                      <Input
                        id="acc-first"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="acc-last">Last Name</FieldLabel>
                      <Input
                        id="acc-last"
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="acc-phone">Phone Number</FieldLabel>
                      <Input
                        id="acc-phone"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1-555-0100"
                      />
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="acc-tz">Preferred Timezone</FieldLabel>
                      <Select value={timezone} onValueChange={setTimezone}>
                        <SelectTrigger id="acc-tz">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {!hasBrowserTz && (
                              <SelectItem value={browserTz}>{browserTz} (Local)</SelectItem>
                            )}
                            {COMMON_TIMEZONES.map((tz) => (
                              <SelectItem key={tz.value} value={tz.value}>
                                {tz.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                </FieldGroup>

                <div className="flex justify-end">
                  <Button type="submit" disabled={updateAccountMutation.isPending}>
                    {updateAccountMutation.isPending ? (
                      <>
                        <Spinner />
                        Saving changes...
                      </>
                    ) : (
                      <>
                        <Save className="size-4" />
                        Save Personal Details
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* PASSWORD & RESET TAB */}
        <TabsContent value="security" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="text-primary size-5" />
                Change Password
              </CardTitle>
              <CardDescription>
                Updating your password immediately revokes refresh tokens on all other devices.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="sec-current-pwd">Current Password</FieldLabel>
                    <div className="relative">
                      <Input
                        id="sec-current-pwd"
                        type={showCurrentPwd ? 'text' : 'password'}
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        aria-label={showCurrentPwd ? 'Hide current password' : 'Show current password'}
                        onClick={() => setShowCurrentPwd((v) => !v)}
                        className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer"
                      >
                        {showCurrentPwd ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="sec-new-pwd">New Password</FieldLabel>
                    <div className="relative">
                      <Input
                        id="sec-new-pwd"
                        type={showNewPwd ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        aria-label={showNewPwd ? 'Hide new password' : 'Show new password'}
                        onClick={() => setShowNewPwd((v) => !v)}
                        className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer"
                      >
                        {showNewPwd ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>

                    {newPassword.length > 0 && (
                      <div className="flex flex-col gap-2 pt-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Strength</span>
                          <span className="font-semibold">{strength.label}</span>
                        </div>
                        <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
                          <div
                            className={cn(
                              'h-full transition-all',
                              strength.score <= 2
                                ? 'bg-destructive'
                                : strength.score === 3
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                            )}
                            style={{ width: `${(strength.score / 5) * 100}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {strength.checks.map((c) => (
                            <Badge
                              key={c.label}
                              variant={c.met ? 'success' : 'outline'}
                              className="text-[10px]"
                            >
                              {c.label}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="sec-confirm-pwd">Confirm New Password</FieldLabel>
                    <Input
                      id="sec-confirm-pwd"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </Field>
                </FieldGroup>

                <Button type="submit" disabled={changePasswordMutation.isPending}>
                  {changePasswordMutation.isPending ? (
                    <>
                      <Spinner />
                      Updating password...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="size-4" />
                      Update Password
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="text-primary size-5" />
                Reset Password via Security Token
              </CardTitle>
              <CardDescription>
                Generate a 15-minute cryptographic reset token for <span className="font-medium">{user.email}</span> or confirm a recovery token directly.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="bg-muted/35 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                <div className="flex flex-col">
                  <span className="text-xs font-semibold">Step 1: Request Recovery Token</span>
                  <span className="text-muted-foreground text-[11px]">
                    Issues SHA-256 hashed 15-minute reset token
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={forgotMutation.isPending}
                  onClick={handleRequestResetToken}
                >
                  {forgotMutation.isPending ? <Spinner /> : 'Send Reset Token'}
                </Button>
              </div>

              {tokenPreview && (
                <Alert variant="default" className="border-cyan-500/30 bg-cyan-500/8">
                  <KeyRound className="text-primary size-4" />
                  <AlertTitle>Development Reset Token Preview</AlertTitle>
                  <AlertDescription className="break-all font-mono text-xs">
                    {tokenPreview}
                  </AlertDescription>
                </Alert>
              )}

              <Separator />

              <form onSubmit={handleConfirmTokenReset} className="flex flex-col gap-4">
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="sec-reset-token">Recovery Token</FieldLabel>
                    <Input
                      id="sec-reset-token"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste reset token..."
                      className="font-mono text-xs"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="sec-reset-new-pwd">New Password</FieldLabel>
                    <Input
                      id="sec-reset-new-pwd"
                      type="password"
                      required
                      minLength={8}
                      value={tokenNewPassword}
                      onChange={(e) => setTokenNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                    />
                  </Field>
                </FieldGroup>

                <Button type="submit" variant="secondary" disabled={resetPasswordMutation.isPending}>
                  {resetPasswordMutation.isPending ? (
                    <>
                      <Spinner />
                      Resetting...
                    </>
                  ) : (
                    'Confirm Token Reset'
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ACTIVE SESSIONS TAB */}
        <TabsContent value="sessions">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Active Authenticated Sessions</CardTitle>
                <CardDescription>
                  Rotating HttpOnly refresh token sessions linked to your account.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => sessionsQuery.refetch()}
                  disabled={sessionsQuery.isFetching}
                >
                  <RefreshCw className={sessionsQuery.isFetching ? 'size-3.5 animate-spin' : 'size-3.5'} />
                  Refresh
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={handleLogoutOtherSessions}
                  disabled={logoutOthersMutation.isPending}
                >
                  <LogOut className="size-3.5" />
                  Sign Out Other Devices
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {sessionsQuery.isLoading ? (
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                </div>
              ) : (sessionsQuery.data ?? []).length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  No active refresh token sessions recorded.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {(sessionsQuery.data ?? []).map((sess) => (
                    <div
                      key={sess.id}
                      className="flex flex-col justify-between gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Laptop className="text-primary size-4 shrink-0" />
                          <span className="truncate text-sm font-semibold">
                            {sess.userAgent}
                          </span>
                          {sess.isCurrent && <Badge variant="success">Current Session</Badge>}
                        </div>
                        <span className="text-muted-foreground font-mono text-xs">
                          IP: {sess.ipAddress} · Started{' '}
                          {formatFullDateTimeInTimezone(sess.createdAt, displayTimezone)}
                        </span>
                      </div>
                      <span className="text-muted-foreground text-xs">
                        Expires {formatFullDateTimeInTimezone(sess.expiresAt, displayTimezone)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ROLE-SPECIFIC PROFILE TAB */}
        <TabsContent value="role">
          {user.role === 'patient' && (
            <Card>
              <CardHeader>
                <CardTitle>Clinical Health &amp; Allergy Profile</CardTitle>
                <CardDescription>
                  Shared securely with your treating physicians during consultations.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSavePatientDetails} className="flex flex-col gap-4">
                  <FieldGroup>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Field>
                        <FieldLabel htmlFor="role-dob">Date of Birth</FieldLabel>
                        <Input
                          id="role-dob"
                          type="date"
                          required
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="role-gender">Gender</FieldLabel>
                        <Select
                          value={gender}
                          onValueChange={(v) => setGender(v as PatientProfileDTO['gender'])}
                        >
                          <SelectTrigger id="role-gender">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="female">Female</SelectItem>
                              <SelectItem value="male">Male</SelectItem>
                              <SelectItem value="non-binary">Non-binary</SelectItem>
                              <SelectItem value="prefer-not-to-say">Prefer not to say</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="role-blood">Blood Group</FieldLabel>
                        <Select
                          value={bloodGroup}
                          onValueChange={(v) => setBloodGroup(v as PatientProfileDTO['bloodGroup'])}
                        >
                          <SelectTrigger id="role-blood">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {(
                                ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'] as const
                              ).map((bg) => (
                                <SelectItem key={bg} value={bg}>
                                  {bg}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>

                    <Field>
                      <FieldLabel htmlFor="role-allergies">Allergies (comma-separated)</FieldLabel>
                      <Input
                        id="role-allergies"
                        value={allergiesRaw}
                        onChange={(e) => setAllergiesRaw(e.target.value)}
                        placeholder="Penicillin, Sulfa Drugs"
                      />
                      <FieldDescription>
                        Physicians must explicitly acknowledge recorded allergies before signing Rx.
                      </FieldDescription>
                    </Field>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="role-cond">Chronic Conditions</FieldLabel>
                        <Input
                          id="role-cond"
                          value={conditionsRaw}
                          onChange={(e) => setConditionsRaw(e.target.value)}
                          placeholder="Hypertension, Asthma"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="role-meds">Ongoing Medications</FieldLabel>
                        <Input
                          id="role-meds"
                          value={medsRaw}
                          onChange={(e) => setMedsRaw(e.target.value)}
                          placeholder="Cetirizine 10mg PRN"
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="role-ins">Insurance Provider</FieldLabel>
                        <Input
                          id="role-ins"
                          value={insuranceProvider}
                          onChange={(e) => setInsuranceProvider(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="role-pol">Policy Number</FieldLabel>
                        <Input
                          id="role-pol"
                          value={insurancePolicyNumber}
                          onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                          className="font-mono"
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Field>
                        <FieldLabel htmlFor="role-em-name">Emergency Contact</FieldLabel>
                        <Input
                          id="role-em-name"
                          value={emergencyName}
                          onChange={(e) => setEmergencyName(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="role-em-rel">Relationship</FieldLabel>
                        <Input
                          id="role-em-rel"
                          value={emergencyRelationship}
                          onChange={(e) => setEmergencyRelationship(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="role-em-phone">Emergency Phone</FieldLabel>
                        <Input
                          id="role-em-phone"
                          value={emergencyPhone}
                          onChange={(e) => setEmergencyPhone(e.target.value)}
                        />
                      </Field>
                    </div>
                  </FieldGroup>

                  <div className="flex justify-end">
                    <Button type="submit" disabled={updatePatientMutation.isPending}>
                      {updatePatientMutation.isPending ? (
                        <>
                          <Spinner />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="size-4" />
                          Save Health Profile
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {user.role === 'doctor' && (
            <Card>
              <CardHeader>
                <CardTitle>Clinician Practice &amp; Discovery Profile</CardTitle>
                <CardDescription>
                  Controls how your credentials, consultation fee, and bio appear to patients.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveDoctorDetails} className="flex flex-col gap-4">
                  <FieldGroup>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Field>
                        <FieldLabel htmlFor="doc-spec">Primary Specialty</FieldLabel>
                        <Input
                          id="doc-spec"
                          required
                          value={specialty}
                          onChange={(e) => setSpecialty(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="doc-exp">Years Experience</FieldLabel>
                        <Input
                          id="doc-exp"
                          type="number"
                          min={0}
                          max={75}
                          value={yearsOfExperience}
                          onChange={(e) => setYearsOfExperience(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="doc-fee">Consultation Fee (INR ₹)</FieldLabel>
                        <Input
                          id="doc-fee"
                          type="number"
                          min={0}
                          max={25000}
                          value={consultationFee}
                          onChange={(e) => setConsultationFee(e.target.value)}
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="doc-qual">Qualifications (comma-separated)</FieldLabel>
                        <Input
                          id="doc-qual"
                          value={qualificationsRaw}
                          onChange={(e) => setQualificationsRaw(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="doc-subspec">Sub-specialties (comma-separated)</FieldLabel>
                        <Input
                          id="doc-subspec"
                          value={subSpecialtiesRaw}
                          onChange={(e) => setSubSpecialtiesRaw(e.target.value)}
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="doc-clinic">Clinic Address</FieldLabel>
                        <Input
                          id="doc-clinic"
                          required
                          value={clinicAddress}
                          onChange={(e) => setClinicAddress(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="doc-lang">Languages</FieldLabel>
                        <Input
                          id="doc-lang"
                          value={languagesRaw}
                          onChange={(e) => setLanguagesRaw(e.target.value)}
                        />
                      </Field>
                    </div>

                    <Field>
                      <FieldLabel htmlFor="doc-bio">Clinician Biography</FieldLabel>
                      <Textarea
                        id="doc-bio"
                        rows={4}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                      />
                    </Field>
                  </FieldGroup>

                  <div className="flex justify-end">
                    <Button type="submit" disabled={updateDoctorMutation.isPending}>
                      {updateDoctorMutation.isPending ? (
                        <>
                          <Spinner />
                          Saving practice...
                        </>
                      ) : (
                        <>
                          <Save className="size-4" />
                          Save Practice Profile
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {user.role === 'admin' && (
            <Card>
              <CardHeader>
                <CardTitle>Platform Administrator Governance</CardTitle>
                <CardDescription>
                  Your account holds full credential verification and HIPAA audit log permissions.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <Badge variant="warning" className="w-fit">
                    Elevated Admin Privileges
                  </Badge>
                  <span className="text-muted-foreground text-sm">
                    Use the Admin Command Center to review doctor licenses and inspect security events.
                  </span>
                </div>
                <Button asChild>
                  <Link to="/admin">Open Admin Command Center</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
