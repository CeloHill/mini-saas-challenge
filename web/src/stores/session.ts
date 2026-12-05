import { create } from 'zustand';
import type { Company, SessionView, User } from '@/lib/api/types';

export type EndReason = 'logout' | 'expired';

export type SessionStatus = 'checking' | 'signed-in' | 'signed-out';

interface SessionState {
  status: SessionStatus;
  user: User | null;
  company: Company | null;
  endedBy: EndReason | null;
  start(session: SessionView): void;
  refresh(session: SessionView): void;
  end(reason: EndReason | null): void;
  acknowledgeEnd(): void;
}

export const useSession = create<SessionState>()((set) => ({
  status: 'checking',
  user: null,
  company: null,
  endedBy: null,
  start: ({ user, company }) => set({ status: 'signed-in', user, company, endedBy: null }),
  refresh: ({ user, company }) => set({ user, company }),
  end: (reason) => set({ status: 'signed-out', user: null, company: null, endedBy: reason }),
  acknowledgeEnd: () => set({ endedBy: null }),
}));

export const useIsAdmin = () => useSession((s) => s.user?.role === 'admin');
