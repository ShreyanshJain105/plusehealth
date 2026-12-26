import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { api, type SessionBundle } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import type {
  AdminMetricsDTO,
  ApiSuccessResponse,
  AppointmentDTO,
  AppointmentStatus,
  AuditLogDTO,
  DoctorAnalyticsDTO,
  DoctorProfileDTO,
  DoctorScheduleDayDTO,
  EmergencyContact,
  MedicalRecordDTO,
  MedicationScheduleItem,
  PatientIntakeNotes,
  PatientProfileDTO,
  PatientVitalsSummary,
  PaymentIntentDTO,
  PaymentMethodType,
  PrescriptionDTO,
  SessionInfoDTO,
  VerificationStatus,
  WorkingShift,
} from '@/types/contracts';

export interface DoctorsFilterParams {
  search?: string;
  specialty?: string;
  minFee?: number;
  maxFee?: number;
  minRating?: number;
  verifiedOnly?: 'true' | 'false' | boolean;
  sortBy?: 'rating' | 'fee_asc' | 'fee_desc' | 'experience';
}

export interface AppointmentsFilterParams {
  status?: AppointmentStatus;
  date?: string;
}

export interface AuditLogsFilterParams {
  limit?: number;
  action?: string;
  outcome?: 'success' | 'failure' | 'blocked';
}

export const pulseKeys = {
  doctorsAll: ['doctors'] as const,
  doctors: (filters: DoctorsFilterParams) => ['doctors', filters] as const,
  doctorSlotsAll: ['doctor-slots'] as const,
  doctorSlots: (doctorId: string, date: string) => ['doctor-slots', doctorId, date] as const,
  doctorAnalytics: ['doctor-analytics'] as const,
  appointmentsAll: ['appointments'] as const,
  appointments: (filters?: AppointmentsFilterParams) =>
    ['appointments', filters ?? {}] as const,
  patientRecordsAll: ['patient-records'] as const,
  patientRecords: (patientId: string) => ['patient-records', patientId] as const,
  prescriptionsAll: ['prescriptions'] as const,
  prescriptions: (patientId?: string) => ['prescriptions', patientId ?? 'all'] as const,
  adminMetrics: ['admin-metrics'] as const,
  adminDoctorsAll: ['admin-doctors'] as const,
  adminDoctors: (status?: VerificationStatus | 'all') =>
    ['admin-doctors', status ?? 'all'] as const,
  adminAuditLogs: (filters: AuditLogsFilterParams) => ['admin-audit-logs', filters] as const,
  authSessions: ['auth-sessions'] as const,
  paymentsAll: ['payments'] as const,
};

function cleanQueryParams<T extends object>(params: T): Record<string, string | number | boolean> {
  const cleaned: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value as string | number | boolean;
    }
  }
  return cleaned;
}

type AppointmentsSnapshot = Array<[QueryKey, AppointmentDTO[] | undefined]>;

function applyOptimisticAppointmentStatus(
  queryClient: ReturnType<typeof useQueryClient>,
  appointmentId: string,
  updater: (appt: AppointmentDTO) => AppointmentDTO
): AppointmentsSnapshot {
  const previous = queryClient.getQueriesData<AppointmentDTO[]>({
    queryKey: pulseKeys.appointmentsAll,
  });

  queryClient.setQueriesData<AppointmentDTO[]>(
    { queryKey: pulseKeys.appointmentsAll },
    (old) => old?.map((item) => (item.id === appointmentId ? updater(item) : item))
  );

  return previous;
}

function rollbackAppointments(
  queryClient: ReturnType<typeof useQueryClient>,
  snapshot?: AppointmentsSnapshot
): void {
  if (!snapshot) return;
  for (const [key, data] of snapshot) {
    queryClient.setQueryData(key, data);
  }
}

/* ----------------------------- Auth Mutations ----------------------------- */

export interface LoginPayload {
  email: string;
  password: string;
}

export interface SignupPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: 'patient' | 'doctor';
  phone?: string;
  timezone?: string;
  doctorDetails?: {
    specialty: string;
    licenseNumber: string;
    qualifications?: string[];
    yearsOfExperience: number;
    consultationFee: number;
    clinicAddress: string;
    bio?: string;
    languages?: string[];
  };
  patientDetails?: {
    dateOfBirth?: string;
    gender?: 'male' | 'female' | 'non-binary' | 'prefer-not-to-say';
    bloodGroup?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown';
    allergies?: string[];
  };
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  const setSession = useAuthStore((s) => s.setSession);

  return useMutation({
    mutationFn: async (payload: LoginPayload) => {
      const res = await api.post<ApiSuccessResponse<SessionBundle>>('/auth/login', payload);
      return res.data.data;
    },
    onSuccess: (bundle) => {
      setSession(bundle);
      queryClient.clear();
    },
  });
}

export function useSignupMutation() {
  const queryClient = useQueryClient();
  const setSession = useAuthStore((s) => s.setSession);

  return useMutation({
    mutationFn: async (payload: SignupPayload) => {
      const res = await api.post<ApiSuccessResponse<SessionBundle>>('/auth/signup', payload);
      return res.data.data;
    },
    onSuccess: (bundle) => {
      setSession(bundle);
      queryClient.clear();
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((s) => s.clearSession);

  return useMutation({
    mutationFn: async () => {
      await api.post('/auth/logout');
    },
    onSettled: () => {
      clearSession();
      queryClient.clear();
    },
  });
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: async (payload: { email: string }) => {
      const res = await api.post<
        ApiSuccessResponse<{ requested: boolean; resetTokenPreview?: string }>
      >('/auth/forgot-password', payload);
      return res.data.data;
    },
  });
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: async (payload: { token: string; newPassword: string }) => {
      const res = await api.post<ApiSuccessResponse<{ reset: boolean }>>(
        '/auth/reset-password',
        payload
      );
      return res.data.data;
    },
  });
}

export interface UpdateAccountProfilePayload {
  firstName?: string;
  lastName?: string;
  phone?: string;
  timezone?: string;
  avatarUrl?: string;
}

export function useUpdateAccountProfileMutation() {
  const queryClient = useQueryClient();
  const setSession = useAuthStore((s) => s.setSession);

  return useMutation({
    mutationFn: async (payload: UpdateAccountProfilePayload) => {
      const res = await api.patch<ApiSuccessResponse<SessionBundle>>('/auth/profile', payload);
      return res.data.data;
    },
    onSuccess: (bundle) => {
      setSession(bundle);
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorAnalytics });
    },
  });
}

export function useChangePasswordMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { currentPassword: string; newPassword: string }) => {
      const res = await api.patch<ApiSuccessResponse<{ changed: boolean }>>(
        '/auth/change-password',
        payload
      );
      return res.data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.authSessions });
    },
  });
}

export function useActiveSessionsQuery(enabled = true) {
  return useQuery({
    queryKey: pulseKeys.authSessions,
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<SessionInfoDTO[]>>('/auth/sessions');
      return res.data.data;
    },
    enabled,
  });
}

export function useLogoutOtherSessionsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const res = await api.post<ApiSuccessResponse<{ revokedCount: number }>>('/auth/logout-all');
      return res.data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.authSessions });
    },
  });
}

/* ----------------------------- Doctor Discovery --------------------------- */

export interface DoctorsQueryResult {
  doctors: DoctorProfileDTO[];
  meta: {
    specialties: string[];
    total: number;
  };
}

export async function fetchDoctorsDirectory(
  filters: DoctorsFilterParams = {}
): Promise<DoctorsQueryResult> {
  const params = cleanQueryParams({
    verifiedOnly: 'true',
    ...filters,
  });
  const res = await api.get<ApiSuccessResponse<DoctorProfileDTO[]>>('/doctors', { params });
  const meta = (res.data.meta ?? {}) as { specialties?: string[]; total?: number };
  return {
    doctors: res.data.data,
    meta: {
      specialties: Array.isArray(meta.specialties) ? meta.specialties : [],
      total: typeof meta.total === 'number' ? meta.total : res.data.data.length,
    },
  };
}

export function useDoctorsQuery(filters: DoctorsFilterParams = {}, enabled = true) {
  return useQuery({
    queryKey: pulseKeys.doctors(filters),
    queryFn: () => fetchDoctorsDirectory(filters),
    enabled,
    staleTime: 60_000,
  });
}

export function useDoctorSlotsQuery(doctorId: string | undefined, date: string | undefined) {
  return useQuery({
    queryKey: pulseKeys.doctorSlots(doctorId ?? '', date ?? ''),
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<DoctorScheduleDayDTO>>(
        `/doctors/${doctorId}/slots`,
        { params: { date } }
      );
      return res.data.data;
    },
    enabled: Boolean(doctorId && date),
    staleTime: 10_000,
  });
}

export interface UpdateDoctorSchedulePayload {
  timezone?: string;
  slotDurationMinutes?: number;
  bufferMinutes?: number;
  workingShifts?: WorkingShift[];
  blockedDates?: string[];
}

export function useUpdateDoctorScheduleMutation() {
  const queryClient = useQueryClient();
  const updateDoctorProfile = useAuthStore((s) => s.updateDoctorProfile);

  return useMutation({
    mutationFn: async (payload: UpdateDoctorSchedulePayload) => {
      const res = await api.put<ApiSuccessResponse<DoctorProfileDTO>>(
        '/doctors/me/schedule',
        payload
      );
      return res.data.data;
    },
    onSuccess: (updatedDoctor) => {
      updateDoctorProfile(updatedDoctor);
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorSlotsAll });
    },
  });
}

export interface UpdateDoctorProfilePayload {
  specialty?: string;
  subSpecialties?: string[];
  qualifications?: string[];
  yearsOfExperience?: number;
  consultationFee?: number;
  bio?: string;
  languages?: string[];
  clinicAddress?: string;
  phone?: string;
  timezone?: string;
}

export function useUpdateDoctorProfileMutation() {
  const queryClient = useQueryClient();
  const updateDoctorProfile = useAuthStore((s) => s.updateDoctorProfile);

  return useMutation({
    mutationFn: async (payload: UpdateDoctorProfilePayload) => {
      const res = await api.patch<ApiSuccessResponse<DoctorProfileDTO>>(
        '/doctors/me/profile',
        payload
      );
      return res.data.data;
    },
    onSuccess: (updatedDoctor) => {
      updateDoctorProfile(updatedDoctor);
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorAnalytics });
    },
  });
}

export function useDoctorAnalyticsQuery(enabled = true) {
  return useQuery({
    queryKey: pulseKeys.doctorAnalytics,
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<DoctorAnalyticsDTO>>('/doctors/me/analytics');
      return res.data.data;
    },
    enabled,
    staleTime: 30_000,
  });
}

/* ----------------------------- Appointments ------------------------------- */

export function useAppointmentsQuery(filters: AppointmentsFilterParams = {}, enabled = true) {
  const params = cleanQueryParams(filters);

  return useQuery({
    queryKey: pulseKeys.appointments(filters),
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<AppointmentDTO[]>>('/appointments', { params });
      return res.data.data;
    },
    enabled,
  });
}

export interface HoldSlotPayload {
  doctorId: string;
  date: string;
  timeSlot: string;
  patientTimezone?: string;
  visitType?: 'video' | 'in-person';
}

export function useHoldSlotMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: HoldSlotPayload) => {
      const res = await api.post<ApiSuccessResponse<AppointmentDTO>>('/appointments/hold', payload);
      return res.data.data;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: pulseKeys.doctorSlots(variables.doctorId, variables.date),
      });
    },
    onError: (_error, variables) => {
      void queryClient.invalidateQueries({
        queryKey: pulseKeys.doctorSlots(variables.doctorId, variables.date),
      });
    },
  });
}

export interface BookAppointmentPayload {
  doctorId: string;
  date: string;
  timeSlot: string;
  patientTimezone?: string;
  visitType: 'video' | 'in-person';
  intake: PatientIntakeNotes;
  holdAppointmentId?: string;
  paymentIntentId?: string;
}

export function useBookAppointmentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: BookAppointmentPayload) => {
      const res = await api.post<ApiSuccessResponse<AppointmentDTO>>('/appointments', payload);
      return res.data.data;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({
        queryKey: pulseKeys.doctorSlots(variables.doctorId, variables.date),
      });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.patientRecordsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorAnalytics });
    },
    onError: (_error, variables) => {
      void queryClient.invalidateQueries({
        queryKey: pulseKeys.doctorSlots(variables.doctorId, variables.date),
      });
    },
  });
}

export function useApproveAppointmentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { appointmentId: string; doctorNotes?: string }) => {
      const res = await api.patch<ApiSuccessResponse<AppointmentDTO>>(
        `/appointments/${payload.appointmentId}/approve`,
        { doctorNotes: payload.doctorNotes }
      );
      return res.data.data;
    },
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: pulseKeys.appointmentsAll });
      const snapshot = applyOptimisticAppointmentStatus(
        queryClient,
        variables.appointmentId,
        (appt) => ({
          ...appt,
          status: 'confirmed',
          doctorNotes: variables.doctorNotes ?? appt.doctorNotes,
        })
      );
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      rollbackAppointments(queryClient, context?.snapshot);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorAnalytics });
    },
  });
}

export function useCompleteAppointmentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { appointmentId: string; doctorNotes?: string }) => {
      const res = await api.patch<ApiSuccessResponse<AppointmentDTO>>(
        `/appointments/${payload.appointmentId}/complete`,
        { doctorNotes: payload.doctorNotes }
      );
      return res.data.data;
    },
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: pulseKeys.appointmentsAll });
      const snapshot = applyOptimisticAppointmentStatus(
        queryClient,
        variables.appointmentId,
        (appt) => ({
          ...appt,
          status: 'completed',
          doctorNotes: variables.doctorNotes ?? appt.doctorNotes,
        })
      );
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      rollbackAppointments(queryClient, context?.snapshot);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.patientRecordsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorAnalytics });
    },
  });
}

export function useCancelAppointmentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { appointmentId: string; reason?: string }) => {
      const res = await api.patch<ApiSuccessResponse<AppointmentDTO>>(
        `/appointments/${payload.appointmentId}/cancel`,
        { reason: payload.reason }
      );
      return res.data.data;
    },
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: pulseKeys.appointmentsAll });
      const snapshot = applyOptimisticAppointmentStatus(
        queryClient,
        variables.appointmentId,
        (appt) => ({
          ...appt,
          status: 'cancelled',
          cancellationReason: variables.reason ?? appt.cancellationReason,
        })
      );
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      rollbackAppointments(queryClient, context?.snapshot);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorSlotsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorAnalytics });
    },
  });
}

export function useRescheduleAppointmentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      appointmentId: string;
      newDate: string;
      newTimeSlot: string;
      patientTimezone?: string;
    }) => {
      const res = await api.patch<ApiSuccessResponse<AppointmentDTO>>(
        `/appointments/${payload.appointmentId}/reschedule`,
        {
          newDate: payload.newDate,
          newTimeSlot: payload.newTimeSlot,
          patientTimezone: payload.patientTimezone,
        }
      );
      return res.data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorSlotsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorsAll });
    },
  });
}

export function useUpdateMeetingLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      appointmentId: string;
      meetingLink?: string;
      resetToAuto?: boolean;
    }) => {
      const res = await api.patch<ApiSuccessResponse<AppointmentDTO>>(
        `/appointments/${payload.appointmentId}/meeting-link`,
        {
          meetingLink: payload.meetingLink,
          resetToAuto: payload.resetToAuto,
        }
      );
      return res.data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
    },
  });
}

/* ----------------------------- Patients & EHR ----------------------------- */

export interface UpdatePatientProfilePayload {
  dateOfBirth?: string;
  gender?: 'male' | 'female' | 'non-binary' | 'prefer-not-to-say';
  bloodGroup?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown';
  allergies?: string[];
  chronicConditions?: string[];
  currentMedications?: string[];
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  emergencyContact?: EmergencyContact;
  latestVitals?: PatientVitalsSummary;
}

export function useUpdatePatientProfileMutation() {
  const queryClient = useQueryClient();
  const updatePatientProfile = useAuthStore((s) => s.updatePatientProfile);

  return useMutation({
    mutationFn: async (payload: UpdatePatientProfilePayload) => {
      const res = await api.put<ApiSuccessResponse<PatientProfileDTO>>('/patients/me', payload);
      return res.data.data;
    },
    onSuccess: (updatedProfile) => {
      updatePatientProfile(updatedProfile);
      void queryClient.invalidateQueries({ queryKey: pulseKeys.patientRecordsAll });
    },
  });
}

export interface PatientRecordsBundle {
  profile: PatientProfileDTO | null;
  records: MedicalRecordDTO[];
  prescriptions: PrescriptionDTO[];
}

export function usePatientRecordsQuery(patientId: string | undefined) {
  return useQuery({
    queryKey: pulseKeys.patientRecords(patientId ?? ''),
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<PatientRecordsBundle>>(
        `/patients/${patientId}/records`
      );
      return res.data.data;
    },
    enabled: Boolean(patientId),
  });
}

/* ----------------------------- Prescriptions ------------------------------ */

export function usePrescriptionsQuery(patientId?: string, enabled = true) {
  return useQuery({
    queryKey: pulseKeys.prescriptions(patientId),
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<PrescriptionDTO[]>>('/prescriptions', {
        params: patientId ? { patientId } : undefined,
      });
      return res.data.data;
    },
    enabled,
  });
}

export type MedicationDraftItem = Omit<
  MedicationScheduleItem,
  'dosesPerDay' | 'doseTimes' | 'totalQuantity'
> & {
  dosesPerDay?: number;
  doseTimes?: string[];
  totalQuantity?: number;
};

export interface IssuePrescriptionPayload {
  appointmentId: string;
  diagnosis: string;
  icd10Code?: string;
  clinicalSummary?: string;
  vitals?: PatientVitalsSummary;
  medications: MedicationDraftItem[];
  labTestsRecommended?: string[];
  followUpDate?: string;
  allergyAcknowledged: boolean;
}

export function useIssuePrescriptionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: IssuePrescriptionPayload) => {
      const res = await api.post<ApiSuccessResponse<PrescriptionDTO>>('/prescriptions', payload);
      return res.data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.prescriptionsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.patientRecordsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorAnalytics });
    },
  });
}

/* ----------------------------- Admin Operations --------------------------- */

export function useAdminMetricsQuery(enabled = true) {
  return useQuery({
    queryKey: pulseKeys.adminMetrics,
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<AdminMetricsDTO>>('/admin/metrics');
      return res.data.data;
    },
    enabled,
  });
}

export function useAdminDoctorsQuery(status?: VerificationStatus | 'all') {
  return useQuery({
    queryKey: pulseKeys.adminDoctors(status),
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<DoctorProfileDTO[]>>('/admin/doctors', {
        params: status && status !== 'all' ? { status } : undefined,
      });
      return res.data.data;
    },
  });
}

export function useVerifyDoctorMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      doctorId: string;
      status: 'verified' | 'rejected';
      verificationNotes?: string;
    }) => {
      const res = await api.patch<ApiSuccessResponse<DoctorProfileDTO>>(
        `/admin/doctors/${payload.doctorId}/verify`,
        {
          status: payload.status,
          verificationNotes: payload.verificationNotes,
        }
      );
      return res.data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.adminDoctorsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.adminMetrics });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorsAll });
    },
  });
}

export function useAdminAuditLogsQuery(filters: AuditLogsFilterParams = {}) {
  const params = cleanQueryParams(filters);

  return useQuery({
    queryKey: pulseKeys.adminAuditLogs(filters),
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<AuditLogDTO[]>>('/admin/audit-logs', {
        params,
      });
      return res.data.data;
    },
  });
}

export function useSubmitAppointmentReviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { appointmentId: string; rating: number; comment?: string }) => {
      const res = await api.post<ApiSuccessResponse<AppointmentDTO>>(
        `/appointments/${payload.appointmentId}/review`,
        { rating: payload.rating, comment: payload.comment }
      );
      return res.data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: pulseKeys.doctorsAll });
    },
  });
}

/* ----------------------------- PulsePay Gateway --------------------------- */

export function usePaymentsQuery(enabled = true) {
  return useQuery({
    queryKey: pulseKeys.paymentsAll,
    queryFn: async () => {
      const res = await api.get<ApiSuccessResponse<PaymentIntentDTO[]>>('/payments');
      return res.data.data;
    },
    enabled,
  });
}

export function useCreatePaymentIntentMutation() {
  return useMutation({
    mutationFn: async (payload: { doctorId: string; idempotencyKey?: string }) => {
      const res = await api.post<ApiSuccessResponse<PaymentIntentDTO>>('/payments/intents', payload);
      return res.data.data;
    },
  });
}

export interface ConfirmPaymentPayload {
  intentId: string;
  clientSecret: string;
  paymentMethodType: PaymentMethodType;
  upiId?: string;
  card?: {
    cardNumber: string;
    expMonth: string;
    expYear: string;
    cvv: string;
    cardholderName: string;
  };
  netbanking?: {
    bankCode: string;
  };
  wallet?: {
    walletProvider: string;
  };
  simulateOutcome?: 'succeed' | 'fail';
}

export function useConfirmPaymentIntentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ intentId, ...body }: ConfirmPaymentPayload) => {
      const res = await api.post<ApiSuccessResponse<PaymentIntentDTO>>(
        `/payments/intents/${encodeURIComponent(intentId)}/confirm`,
        body
      );
      return res.data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pulseKeys.paymentsAll });
    },
  });
}
