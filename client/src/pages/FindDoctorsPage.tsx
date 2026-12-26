import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  Clock,
  Globe2,
  GraduationCap,
  Heart,
  MapPin,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { BookingModal } from '@/components/BookingModal';
import { DoctorCompareDialog } from '@/components/DoctorCompareDialog';
import { DoctorDetailDialog } from '@/components/DoctorDetailDialog';
import { Spatial3DCard } from '@/components/Spatial3DCard';
import { UserAvatar } from '@/components/UserAvatar';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
  Empty,
  EmptyContent,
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
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useDoctorsQuery, type DoctorsFilterParams } from '@/hooks/usePulseHealthQueries';
import { formatShortDateInTimezone } from '@/lib/date';
import { formatCurrency, formatUtcInTimezone } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type { DoctorProfileDTO } from '@/types/contracts';

const FEE_SLIDER_MAX = 3000;

export function FindDoctorsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const shouldReduceMotion = useReducedMotion();
  const user = useAuthStore((s) => s.user);
  const displayTimezone = useUiStore((s) => s.displayTimezone);

  const isDoctor = user?.role === 'doctor';
  const isAdmin = user?.role === 'admin';
  const canBrowseDirectory = !isDoctor;

  const initialSpecialty = searchParams.get('specialty') || 'all';
  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [specialty, setSpecialty] = React.useState(initialSpecialty);
  const [maxFeeCap, setMaxFeeCap] = React.useState(FEE_SLIDER_MAX);
  const [minRating, setMinRating] = React.useState<'all' | '4.5' | '4.8'>('all');
  const [sortBy, setSortBy] = React.useState<NonNullable<DoctorsFilterParams['sortBy']>>('rating');

  const [bookingDoctor, setBookingDoctor] = React.useState<DoctorProfileDTO | null>(null);
  const [detailDoctor, setDetailDoctor] = React.useState<DoctorProfileDTO | null>(null);
  const [favoriteIds, setFavoriteIds] = React.useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('pulsehealth-favorite-doctors');
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [savedOnly, setSavedOnly] = React.useState(false);
  const [compareIds, setCompareIds] = React.useState<string[]>([]);
  const [compareOpen, setCompareOpen] = React.useState(false);

  React.useEffect(() => {
    const paramSpec = searchParams.get('specialty');
    setSpecialty(paramSpec && paramSpec.trim() ? paramSpec : 'all');
  }, [searchParams]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  function handleSpecialtyChange(nextSpec: string) {
    setSpecialty(nextSpec);
    const nextParams = new URLSearchParams(searchParams);
    if (nextSpec === 'all') {
      nextParams.delete('specialty');
    } else {
      nextParams.set('specialty', nextSpec);
    }
    setSearchParams(nextParams, { replace: true });
  }

  const filters: DoctorsFilterParams = {
    search: debouncedSearch || undefined,
    specialty: specialty === 'all' ? undefined : specialty,
    maxFee: maxFeeCap < FEE_SLIDER_MAX ? maxFeeCap : undefined,
    minRating: minRating === 'all' ? undefined : Number(minRating),
    sortBy,
    verifiedOnly: 'true',
  };

  const doctorsQuery = useDoctorsQuery(filters, canBrowseDirectory);
  const allDoctors = doctorsQuery.data?.doctors ?? [];
  const doctors = savedOnly
    ? allDoctors.filter((d) => favoriteIds.includes(d.id))
    : allDoctors;
  const compareDoctors = allDoctors.filter((d) => compareIds.includes(d.id));
  const specialties = doctorsQuery.data?.meta.specialties ?? [];

  function toggleFavoriteDoctor(id: string) {
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem('pulsehealth-favorite-doctors', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }

  function toggleCompareDoctor(doc: DoctorProfileDTO) {
    setCompareIds((prev) => {
      if (prev.includes(doc.id)) {
        return prev.filter((id) => id !== doc.id);
      }
      if (prev.length >= 3) {
        toast.info('You can compare up to 3 specialists side-by-side.');
        return prev;
      }
      return [...prev, doc.id];
    });
  }

  const hasActiveFilters =
    Boolean(searchInput) ||
    specialty !== 'all' ||
    maxFeeCap < FEE_SLIDER_MAX ||
    minRating !== 'all' ||
    sortBy !== 'rating' ||
    savedOnly;

  function resetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    handleSpecialtyChange('all');
    setMaxFeeCap(FEE_SLIDER_MAX);
    setMinRating('all');
    setSortBy('rating');
    setSavedOnly(false);
  }

  function handleBookClick(doctor: DoctorProfileDTO) {
    if (!user) {
      toast.info('Please sign in with a patient account to book a consultation.');
      navigate('/auth', { state: { from: '/doctors' } });
      return;
    }
    if (user.role !== 'patient') {
      toast.info(
        `You are signed in as ${user.role}. Switch to a patient account to book consultations.`
      );
      return;
    }
    setBookingDoctor(doctor);
  }

  if (isDoctor) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-14 sm:px-6">
        <Card className="border-primary/25 shadow-md">
          <CardHeader>
            <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-xl">
              <Stethoscope className="size-5" />
            </div>
            <CardTitle className="text-xl">Attending Clinician Workspace Active</CardTitle>
            <CardDescription>
              The patient specialist-booking directory is disabled while signed in with a Physician
              account. Use your Doctor Station to manage incoming visits, earnings, and shifts.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex flex-wrap gap-3">
            <Button asChild>
              <Link to="/doctor">
                Open Consultation Queue
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/doctor?tab=earnings">
                <Wallet className="size-4" />
                Earnings &amp; Analytics
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col overflow-x-clip">
      {/* Compact Clinical Directory Header */}
      <section className="clinical-grid-bg border-b bg-gradient-to-br from-primary/8 via-background to-background">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info" className="w-fit">
              <ShieldCheck className="size-3.5" />
              Board-Verified Indian Specialists
            </Badge>
            <Badge variant="outline" className="w-fit">
              <Globe2 className="size-3.5" />
              Slots displayed in {displayTimezone}
            </Badge>
            {isAdmin && (
              <Badge variant="secondary" className="w-fit">
                Admin Inspection View
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Find &amp; Book Verified Physicians
          </h1>
          <p className="text-muted-foreground max-w-3xl text-sm leading-relaxed sm:text-base">
            Filter verified clinicians by specialty, consultation fee in INR, and verified patient
            ratings. Reserve an atomic 5-minute slot hold, complete payment via self-hosted PulsePay
            INR, and receive a time-scoped consultation link.
          </p>
        </div>
      </section>

      {/* Verified Specialist Discovery Directory */}
      <section className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <div className="flex items-center gap-2">
              <Stethoscope className="text-primary size-5" />
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                {doctorsQuery.isLoading
                  ? 'Loading verified clinicians...'
                  : `${doctors.length} Verified ${doctors.length === 1 ? 'Clinician' : 'Clinicians'} Available`}
              </h2>
            </div>
            <p className="text-muted-foreground text-sm">
              Transparent consultation fees in INR with instant online or clinic booking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={savedOnly ? 'default' : 'outline'}
              onClick={() => setSavedOnly((v) => !v)}
              className="h-7 gap-1 rounded-full px-3 text-xs"
            >
              <Heart className={savedOnly ? 'size-3 fill-current' : 'size-3 text-rose-500'} />
              Saved ({favoriteIds.length})
            </Button>
            {specialties.slice(0, 6).map((spec) => (
              <Button
                key={spec}
                type="button"
                size="sm"
                variant={specialty === spec ? 'default' : 'outline'}
                onClick={() => handleSpecialtyChange(specialty === spec ? 'all' : spec)}
                className="h-7 rounded-full px-3 text-xs"
              >
                {spec}
              </Button>
            ))}
            {hasActiveFilters && (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Search & Filter Command Bar */}
        <Card className="bg-card/95 shadow-sm backdrop-blur-xs">
          <CardContent className="pt-1">
            <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
              <Field className="sm:col-span-2 lg:col-span-4">
                <FieldLabel htmlFor="doctor-search">Search physician or symptom focus</FieldLabel>
                <div className="relative">
                  <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                  <Input
                    id="doctor-search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Name, specialty, sub-specialty..."
                    className="pl-9"
                  />
                </div>
              </Field>

              <Field className="lg:col-span-2">
                <FieldLabel htmlFor="filter-specialty">Specialty</FieldLabel>
                <Select value={specialty} onValueChange={handleSpecialtyChange}>
                  <SelectTrigger id="filter-specialty">
                    <SelectValue placeholder="All Specialties" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">All Specialties</SelectItem>
                      {specialties.map((spec) => (
                        <SelectItem key={spec} value={spec}>
                          {spec}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field className="lg:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="filter-max-fee">Max Fee</FieldLabel>
                  <span className="text-primary tabular-nums text-xs font-semibold">
                    {maxFeeCap >= FEE_SLIDER_MAX ? 'Any' : `<= ${formatCurrency(maxFeeCap)}`}
                  </span>
                </div>
                <input
                  id="filter-max-fee"
                  type="range"
                  min={300}
                  max={FEE_SLIDER_MAX}
                  step={100}
                  value={maxFeeCap}
                  onChange={(e) => setMaxFeeCap(Number(e.target.value))}
                  className="accent-primary h-9 w-full cursor-pointer"
                />
              </Field>

              <Field className="lg:col-span-2">
                <FieldLabel>Minimum Rating</FieldLabel>
                <ToggleGroup
                  type="single"
                  value={minRating}
                  onValueChange={(val) => {
                    if (val === 'all' || val === '4.5' || val === '4.8') {
                      setMinRating(val);
                    }
                  }}
                  className="w-full"
                >
                  <ToggleGroupItem value="all" size="sm" className="flex-1">
                    All
                  </ToggleGroupItem>
                  <ToggleGroupItem value="4.5" size="sm" className="flex-1">
                    4.5+
                  </ToggleGroupItem>
                  <ToggleGroupItem value="4.8" size="sm" className="flex-1">
                    4.8+
                  </ToggleGroupItem>
                </ToggleGroup>
              </Field>

              <Field className="lg:col-span-2">
                <FieldLabel htmlFor="filter-sort">Sort By</FieldLabel>
                <Select
                  value={sortBy}
                  onValueChange={(val) =>
                    setSortBy(val as NonNullable<DoctorsFilterParams['sortBy']>)
                  }
                >
                  <SelectTrigger id="filter-sort">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="rating">Highest Rated</SelectItem>
                      <SelectItem value="experience">Most Experienced</SelectItem>
                      <SelectItem value="fee_asc">Fee: Low to High</SelectItem>
                      <SelectItem value="fee_desc">Fee: High to Low</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        {doctorsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx}>
                <CardHeader className="flex flex-row items-center gap-3">
                  <Skeleton className="size-12 rounded-full" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-8 w-full" />
                </CardContent>
                <CardFooter>
                  <Skeleton className="h-9 w-full" />
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : doctorsQuery.isError ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Unable to load clinician directory</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>Please verify the API server is reachable and try again.</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => doctorsQuery.refetch()}
              >
                <RefreshCw className="size-3.5" />
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : doctors.length === 0 ? (
          <Empty className="py-14">
            <EmptyHeader>
              <EmptyMedia>
                <Search />
              </EmptyMedia>
              <EmptyTitle>No clinicians match these filters</EmptyTitle>
              <EmptyDescription>
                Try widening your consultation fee cap, lowering the minimum rating, or clearing the
                specialty filter.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button type="button" variant="outline" onClick={resetFilters}>
                <RotateCcw className="size-4" />
                Clear all filters
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {doctors.map((doc, idx) => {
              const doctorName = doc.user?.fullName
                ? `Dr. ${doc.user.fullName.replace(/^Dr\.?\s*/i, '')}`
                : 'Attending Clinician';

              const nextSlotLabel = doc.nextAvailableSlot
                ? `${formatShortDateInTimezone(doc.nextAvailableSlot.isoStartUtc, displayTimezone)}, ${formatUtcInTimezone(doc.nextAvailableSlot.isoStartUtc, displayTimezone)}`
                : null;

              return (
                <motion.div
                  key={doc.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: shouldReduceMotion ? 0 : Math.min(idx * 0.04, 0.24),
                  }}
                >
                  <Spatial3DCard maxTiltDeg={3.5} glareOpacity={0.1}>
                    <Card className="glass-surface flex h-full flex-col justify-between transition-shadow hover:shadow-lg">
                    <CardHeader className="flex flex-row items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <UserAvatar
                          name={doctorName}
                          avatarUrl={doc.user?.avatarUrl}
                          className="size-12 border"
                        />
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-base leading-tight font-bold">{doctorName}</h3>
                            {doc.verificationStatus === 'verified' && (
                              <ShieldCheck
                                aria-label="Verified credentials"
                                className="text-primary size-4 shrink-0"
                              />
                            )}
                          </div>
                          <span className="text-primary text-xs font-semibold">{doc.specialty}</span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleFavoriteDoctor(doc.id)}
                            aria-label={
                              favoriteIds.includes(doc.id)
                                ? `Remove ${doctorName} from saved shortlist`
                                : `Save ${doctorName} to shortlist`
                            }
                            className="hover:bg-accent rounded-md p-1 transition-colors"
                          >
                            <Heart
                              className={
                                favoriteIds.includes(doc.id)
                                  ? 'size-4 fill-rose-500 text-rose-500'
                                  : 'text-muted-foreground size-4'
                              }
                            />
                          </button>
                          <div className="flex items-center gap-1 text-xs font-semibold">
                            <Star className="size-3.5 fill-amber-400 text-amber-400" />
                            <span className="tabular-nums">{doc.rating.toFixed(1)}</span>
                            <span className="text-muted-foreground font-normal tabular-nums">
                              ({doc.reviewCount})
                            </span>
                          </div>
                        </div>
                        <span className="tabular-nums text-base font-bold">
                          {formatCurrency(doc.consultationFee, doc.currency)}
                        </span>
                      </div>
                    </CardHeader>

                    <CardContent className="flex flex-col gap-3">
                      {doc.bio && (
                        <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                          {doc.bio}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5">
                        {doc.qualifications.slice(0, 3).map((q) => (
                          <Badge key={q} variant="secondary" className="text-[11px]">
                            <GraduationCap className="size-3" />
                            {q}
                          </Badge>
                        ))}
                        <Badge variant="outline" className="tabular-nums text-[11px]">
                          {doc.yearsOfExperience} yrs exp
                        </Badge>
                      </div>

                      <div className="text-muted-foreground flex flex-col gap-1 text-xs">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="size-3.5 shrink-0" />
                          <span className="truncate">{doc.clinicAddress}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Globe2 className="size-3.5 shrink-0" />
                          <span className="truncate">
                            Languages: {doc.languages.join(', ')} ({doc.timezone})
                          </span>
                        </div>
                      </div>

                      <div className="bg-muted/40 flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                        <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                          <Clock className="text-primary size-3.5" />
                          Next Available
                        </span>
                        {nextSlotLabel ? (
                          <Badge variant="success" className="tabular-nums">
                            <Sparkles className="size-3" />
                            {nextSlotLabel}
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Check calendar</Badge>
                        )}
                      </div>
                    </CardContent>

                    <CardFooter className="flex flex-col gap-2">
                      <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={() => setDetailDoctor(doc)}
                        >
                          View Profile
                        </Button>
                        <Button
                          type="button"
                          className="w-full"
                          onClick={() => handleBookClick(doc)}
                        >
                          <CalendarCheck className="size-4" />
                          Book Slot
                        </Button>
                      </div>
                      <Button
                        type="button"
                        variant={compareIds.includes(doc.id) ? 'secondary' : 'ghost'}
                        size="sm"
                        className="h-7 w-full text-xs"
                        onClick={() => toggleCompareDoctor(doc)}
                      >
                        <Scale className="size-3.5" />
                        {compareIds.includes(doc.id) ? 'Added to Compare' : 'Compare Side-by-Side'}
                      </Button>
                    </CardFooter>
                  </Card>
                  </Spatial3DCard>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </section>

      <DoctorDetailDialog
        doctor={detailDoctor}
        open={Boolean(detailDoctor)}
        onOpenChange={(open) => {
          if (!open) setDetailDoctor(null);
        }}
        onBook={(doc) => handleBookClick(doc)}
      />

      <BookingModal
        doctor={bookingDoctor}
        open={Boolean(bookingDoctor)}
        onOpenChange={(open) => {
          if (!open) setBookingDoctor(null);
        }}
        onBooked={() => {
          navigate('/patient');
        }}
      />

      <DoctorCompareDialog
        doctors={compareDoctors}
        open={compareOpen}
        onOpenChange={setCompareOpen}
        displayTimezone={displayTimezone}
        onRemoveDoctor={(id) => setCompareIds((prev) => prev.filter((item) => item !== id))}
        onBookDoctor={(doc) => handleBookClick(doc)}
      />

      {compareDoctors.length > 0 && (
        <div className="glass-header fixed right-4 bottom-4 left-4 z-30 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 shadow-xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info" className="gap-1">
              <Scale className="size-3" />
              Compare ({compareDoctors.length}/3)
            </Badge>
            {compareDoctors.map((doc) => (
              <Badge key={doc.id} variant="secondary" className="gap-1 pr-1 text-xs">
                {doc.user?.fullName ?? doc.specialty}
                <button
                  type="button"
                  aria-label="Remove from compare"
                  onClick={() => toggleCompareDoctor(doc)}
                  className="hover:text-destructive rounded p-0.5"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setCompareIds([])}>
              Clear
            </Button>
            <Button type="button" size="sm" onClick={() => setCompareOpen(true)}>
              Compare Side-by-Side
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
