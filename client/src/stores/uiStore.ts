import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getBrowserTimezone } from '@/lib/utils';

export type ThemeMode = 'light' | 'dark';

interface UiState {
  theme: ThemeMode;
  displayTimezone: string;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setDisplayTimezone: (timezone: string) => void;
  syncThemeClass: () => void;
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      theme: 'light',
      displayTimezone: getBrowserTimezone(),
      setTheme: (theme) => {
        applyThemeToDocument(theme);
        set({ theme });
      },
      toggleTheme: () => {
        const nextTheme: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
        applyThemeToDocument(nextTheme);
        set({ theme: nextTheme });
      },
      setDisplayTimezone: (displayTimezone) => set({ displayTimezone }),
      syncThemeClass: () => {
        applyThemeToDocument(get().theme);
      },
    }),
    {
      name: 'pulsehealth-ui-preferences',
      partialize: (state) => ({
        theme: state.theme,
        displayTimezone: state.displayTimezone,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyThemeToDocument(state.theme);
        }
      },
    }
  )
);
