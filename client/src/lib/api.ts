import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type {
  ApiSuccessResponse,
  DoctorProfileDTO,
  PatientProfileDTO,
  UserDTO,
} from '@/types/contracts';

export interface SessionBundle {
  user: UserDTO;
  doctorProfile?: DoctorProfileDTO | null;
  patientProfile?: PatientProfileDTO | null;
}

interface ApiErrorPayload {
  success?: false;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
  message?: string;
}

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

const AUTH_SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/signup',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
];

let onSessionRefreshed: ((bundle: SessionBundle) => void) | null = null;
let onSessionInvalidated: (() => void) | null = null;

export function registerAuthCallbacks(callbacks: {
  onSessionRefreshed: (bundle: SessionBundle) => void;
  onSessionInvalidated: () => void;
}): void {
  onSessionRefreshed = callbacks.onSessionRefreshed;
  onSessionInvalidated = callbacks.onSessionInvalidated;
}

export function normalizeApiBaseUrl(raw?: string): string {
  const trimmed = (raw || '/api').trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/api') return '/api';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
  }
  return trimmed;
}

export const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_URL);

export function getBackendOrigin(): string {
  if (/^https?:\/\//i.test(API_BASE_URL)) {
    return new URL(API_BASE_URL).origin;
  }
  return '';
}

export function getHealthzUrl(): string {
  const origin = getBackendOrigin();
  return origin ? `${origin}/healthz` : '/healthz';
}

export function resolveBackendPath(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const origin = getBackendOrigin();
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return origin ? `${origin}${normalized}` : normalized;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: () => void;
  reject: (reason?: unknown) => void;
}> = [];

function processQueue(error: unknown): void {
  const queue = failedQueue;
  failedQueue = [];
  for (const item of queue) {
    if (error) {
      item.reject(error);
    } else {
      item.resolve();
    }
  }
}

function shouldSkipRefresh(url?: string): boolean {
  if (!url) return false;
  return AUTH_SKIP_REFRESH_PATHS.some((path) => url.includes(path));
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorPayload>) => {
    const originalRequest = error.config as RetryableConfig | undefined;

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    if (originalRequest._retry || shouldSkipRefresh(originalRequest.url)) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise<void>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then(() => api(originalRequest));
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshResponse = await api.post<ApiSuccessResponse<SessionBundle>>('/auth/refresh');
      if (refreshResponse.data?.data) {
        onSessionRefreshed?.(refreshResponse.data.data);
      }
      processQueue(null);
      return api(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError);
      onSessionInvalidated?.();
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError<ApiErrorPayload>(err)) {
    const payload = err.response?.data;
    if (payload?.error?.message) return payload.error.message;
    if (payload?.message) return payload.message;
    if (err.code === 'ECONNABORTED') return 'Request timed out. Please check your connection and retry.';
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function getApiErrorCode(err: unknown): string | undefined {
  if (axios.isAxiosError<ApiErrorPayload>(err)) {
    return err.response?.data?.error?.code;
  }
  return undefined;
}

export function getApiHttpStatus(err: unknown): number | undefined {
  if (axios.isAxiosError(err)) {
    return err.response?.status;
  }
  return undefined;
}

export function getPrescriptionPdfUrl(prescriptionId: string, inline = true): string {
  const base = API_BASE_URL.replace(/\/+$/, '');
  return `${base}/prescriptions/${encodeURIComponent(prescriptionId)}/pdf${inline ? '?inline=true' : ''}`;
}

export function getPaymentReceiptPdfUrl(intentId: string, inline = true): string {
  const base = API_BASE_URL.replace(/\/+$/, '');
  return `${base}/payments/${encodeURIComponent(intentId)}/receipt/pdf${inline ? '?inline=true' : ''}`;
}
