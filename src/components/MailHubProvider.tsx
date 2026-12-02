"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import type {
  AdminUser,
  ConnectedAccountWithStats,
  SyncResponse,
} from "@/lib/types";

export interface ToastItem {
  id: string;
  message: string;
  variant: "success" | "error" | "info";
}

interface MailHubContextValue {
  user: AdminUser;
  accounts: ConnectedAccountWithStats[];
  accountsLoading: boolean;
  selectedMailbox: string;
  setSelectedMailbox: (email: string) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  syncVersion: number;
  refreshAccounts: () => Promise<void>;
  triggerSync: (silent?: boolean) => Promise<SyncResponse | null>;
  addToast: (message: string, variant?: ToastItem["variant"]) => void;
}

const MailHubContext = createContext<MailHubContextValue | null>(null);

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export function MailHubProvider({
  user,
  children,
}: {
  user: AdminUser;
  children: React.ReactNode;
}) {
  const [accounts, setAccounts] = useState<ConnectedAccountWithStats[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [selectedMailbox, setSelectedMailbox] = useState<string>("all");
  const [globalSearch, setGlobalSearch] = useState<string>("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncVersion, setSyncVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSyncingRef = useRef(false);
  const triggerSyncRef = useRef<((silent?: boolean) => Promise<SyncResponse | null>) | null>(null);

  const addToast = useCallback(
    (message: string, variant: ToastItem["variant"] = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshAccounts = useCallback(async () => {
    try {
      const res = await fetch("/api/accounts", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        accounts?: ConnectedAccountWithStats[];
      };
      if (data.accounts) {
        setAccounts(data.accounts);
      }
    } catch {
      // Keep cached accounts if offline
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const triggerSync = useCallback(
    async (silent = false): Promise<SyncResponse | null> => {
      if (isSyncingRef.current) return null;
      isSyncingRef.current = true;
      setIsSyncing(true);

      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      try {
        const payload =
          selectedMailbox !== "all" ? { accountEmail: selectedMailbox } : {};
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = (await res.json()) as SyncResponse & { error?: string };

        if (!res.ok || data.partialFailure) {
          addToast(
            data.error ? `Sync failed: ${data.error}` : "Sync failed, retrying",
            "error"
          );
          retryTimerRef.current = setTimeout(() => {
            void triggerSyncRef.current?.(true);
          }, 30_000);
        } else if (!silent) {
          addToast(
            data.totalSynced > 0
              ? `Synced ${data.totalSynced} new message${data.totalSynced === 1 ? "" : "s"}`
              : "All mailboxes are up to date",
            "success"
          );
        }

        setLastSyncedAt(data.syncedAt || new Date().toISOString());
        setSyncVersion((v) => v + 1);
        await refreshAccounts();
        return data;
      } catch {
        addToast("Sync failed, retrying", "error");
        retryTimerRef.current = setTimeout(() => {
          void triggerSyncRef.current?.(true);
        }, 30_000);
        return null;
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [addToast, refreshAccounts, selectedMailbox]
  );

  useEffect(() => {
    triggerSyncRef.current = triggerSync;
  }, [triggerSync]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/accounts", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { accounts?: ConnectedAccountWithStats[] } | null) => {
        if (!cancelled && data?.accounts) {
          setAccounts(data.accounts);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAccountsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Automatic 5-minute background mail sync
  useEffect(() => {
    const interval = setInterval(() => {
      void triggerSync(true);
    }, FIVE_MINUTES_MS);

    return () => {
      clearInterval(interval);
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
    };
  }, [triggerSync]);

  return (
    <MailHubContext.Provider
      value={{
        user,
        accounts,
        accountsLoading,
        selectedMailbox,
        setSelectedMailbox,
        globalSearch,
        setGlobalSearch,
        isSyncing,
        lastSyncedAt,
        syncVersion,
        refreshAccounts,
        triggerSync,
        addToast,
      }}
    >
      {children}

      {/* Toast stack */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 shadow-lg"
          >
            {toast.variant === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : toast.variant === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#FF3B6B]" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-neutral-500" />
            )}
            <span className="flex-1 text-[13px] font-medium">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </MailHubContext.Provider>
  );
}

export function useMailHub() {
  const ctx = useContext(MailHubContext);
  if (!ctx) {
    throw new Error("useMailHub must be used within MailHubProvider");
  }
  return ctx;
}
