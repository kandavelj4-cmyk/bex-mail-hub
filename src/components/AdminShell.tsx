"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  Inbox,
  LayoutDashboard,
  Link2,
  LogOut,
  Mail,
  Menu,
  RefreshCw,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useMailHub } from "./MailHubProvider";

const NAV_ITEMS = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/inbox", label: "All Mails", icon: Inbox },
  { href: "/admin/accounts", label: "Connected Accounts", icon: Link2 },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const {
    user,
    accounts,
    selectedMailbox,
    setSelectedMailbox,
    globalSearch,
    setGlobalSearch,
    isSyncing,
    triggerSync,
    addToast,
  } = useMailHub();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Keyboard shortcut Cmd/Ctrl + K to focus global search
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/admin");
      router.refresh();
    } catch {
      addToast("Logout failed", "error");
      setLoggingOut(false);
    }
  }

  function handleSearchChange(val: string) {
    setGlobalSearch(val);
    if (pathname !== "/admin/inbox" && val.trim().length > 0) {
      router.push("/admin/inbox");
    }
  }

  function handleMailboxSelect(email: string) {
    setSelectedMailbox(email);
    if (pathname !== "/admin/inbox") {
      router.push("/admin/inbox");
    }
  }

  const connectedCount = accounts.filter((a) => a.status === "connected").length;
  const adminInitials = (user.name || user.email || "AD")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-3 py-4">
      <div>
        {/* Brand Logo */}
        <Link
          href="/admin/inbox"
          onClick={() => setMobileMenuOpen(false)}
          className="mb-6 flex items-center gap-2.5 px-2.5 py-1.5"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF3B6B] text-white shadow-xs">
            <Mail className="h-4 w-4" />
          </span>
          <div className="flex flex-col">
            <span className="text-[14px] font-semibold tracking-tight text-[#0A0A0A]">
              BEX Mail Hub
            </span>
            <span className="text-[11px] font-medium text-neutral-400">
              {connectedCount}/10 Mailboxes
            </span>
          </div>
        </Link>

        {/* Navigation Menu */}
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                  active
                    ? "bg-[#0A0A0A] text-white"
                    : "text-neutral-600 hover:bg-neutral-100 hover:text-[#0A0A0A]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    active ? "text-[#FF3B6B]" : "text-neutral-400"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Admin Card + Logout */}
      <div className="space-y-2 border-t border-neutral-100 pt-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-[11px] font-semibold text-white">
            {adminInitials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-neutral-900">
              {user.name}
            </p>
            <p className="truncate text-[11px] text-neutral-400">
              {user.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-[#FF3B6B] disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" />
          <span>{loggingOut ? "Signing out..." : "Logout"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white text-[#0A0A0A]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-neutral-200 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-neutral-200 bg-white">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-neutral-500 hover:bg-neutral-100"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col bg-white">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 lg:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-neutral-200 p-1.5 text-neutral-700 hover:bg-neutral-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Search bar */}
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                ref={searchInputRef}
                type="search"
                value={globalSearch}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search From, To, Subject, Body... (⌘K)"
                className="h-9 w-full rounded-lg border border-neutral-200 bg-neutral-50/70 pl-8.5 pr-3 text-[13px] text-neutral-900 placeholder:text-neutral-400 transition focus:border-[#FF3B6B] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* All Mails Dropdown */}
            <div className="relative hidden sm:block">
              <select
                value={selectedMailbox}
                onChange={(e) => handleMailboxSelect(e.target.value)}
                aria-label="Select mailbox"
                className="h-9 appearance-none rounded-lg border border-neutral-200 bg-white pl-3 pr-8 text-[13px] font-medium text-neutral-800 transition hover:border-neutral-300 focus:border-[#FF3B6B] focus:outline-none"
              >
                <option value="all">All Mails ({accounts.length})</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.email}>
                    {acc.email}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            </div>

            {/* Refresh / Sync Button */}
            <button
              type="button"
              onClick={() => void triggerSync(false)}
              disabled={isSyncing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-[13px] font-medium text-neutral-800 transition hover:bg-neutral-50 disabled:opacity-60"
              title="Sync new messages from Gmail"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#FF3B6B] ${
                  isSyncing ? "animate-spin" : ""
                }`}
              />
              <span className="hidden md:inline">
                {isSyncing ? "Syncing..." : "Refresh"}
              </span>
            </button>

            {/* Admin Avatar */}
            <div
              title={`${user.name} (${user.email})`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-[#0A0A0A] text-[11px] font-semibold text-white"
            >
              {adminInitials}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="min-h-0 flex-1 overflow-auto bg-white">
          {children}
        </main>
      </div>
    </div>
  );
}
