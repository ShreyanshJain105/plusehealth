import { create } from 'zustand';
import { api, registerAuthCallbacks, type SessionBundle } from '@/lib/api';
import type {
  ApiSuccessResponse,
  DoctorProfileDTO,
  PatientProfileDTO,
  UserDTO,
} from '@/types/contracts';

interface AuthState {
  user: UserDTO | null;
  doctorProfile: DoctorProfileDTO | null;
  patientProfile: PatientProfileDTO | null;
  isBootstrapping: boolean;
  setSession: (bundle: SessionBundle) => void;
  updateDoctorProfile: (doctorProfile: DoctorProfileDTO) => void;
  updatePatientProfile: (patientProfile: PatientProfileDTO) => void;
  clearSession: () => void;
  bootstrapSession: () => Promise<void>;
}

let activeBootstrapPromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  doctorProfile: null,
  patientProfile: null,
  isBootstrapping: true,

  setSession: (bundle) =>
    set({
      user: bundle.user,
      doctorProfile: bundle.doctorProfile ?? null,
      patientProfile: bundle.patientProfile ?? null,
      isBootstrapping: false,
    }),

  updateDoctorProfile: (doctorProfile) => set({ doctorProfile }),

  updatePatientProfile: (patientProfile) => set({ patientProfile }),

  clearSession: () =>
    set({
      user: null,
      doctorProfile: null,
      patientProfile: null,
      isBootstrapping: false,
    }),

  bootstrapSession: async () => {
    if (activeBootstrapPromise) {
      return activeBootstrapPromise;
    }

    set({ isBootstrapping: true });

    activeBootstrapPromise = api
      .get<ApiSuccessResponse<SessionBundle | null>>('/auth/session')
      .then((res) => {
        const bundle = res.data.data;
        if (bundle?.user) {
          set({
            user: bundle.user,
            doctorProfile: bundle.doctorProfile ?? null,
            patientProfile: bundle.patientProfile ?? null,
            isBootstrapping: false,
          });
        } else {
          set({
            user: null,
            doctorProfile: null,
            patientProfile: null,
            isBootstrapping: false,
          });
        }
      })
      .catch(() => {
        set({
          user: null,
          doctorProfile: null,
          patientProfile: null,
          isBootstrapping: false,
        });
      })
      .finally(() => {
        activeBootstrapPromise = null;
      });

    return activeBootstrapPromise;
  },
}));

registerAuthCallbacks({
  onSessionRefreshed: (bundle) => {
    useAuthStore.getState().setSession(bundle);
  },
  onSessionInvalidated: () => {
    useAuthStore.getState().clearSession();
  },
});
