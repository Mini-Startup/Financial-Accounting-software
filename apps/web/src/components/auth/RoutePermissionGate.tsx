'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldAlert, ArrowLeft, Lock } from 'lucide-react';
import { usePermissions } from '@/context/AuthPermissionsContext';

type PermReq = { feature: string; action: string };

const ROUTE_PERMISSION_MAP: Array<{ prefix: string; anyOf: PermReq[] }> = [
  { prefix: '/trades/import', anyOf: [{ feature: 'TRADES', action: 'IMPORT' }] },
  { prefix: '/trades', anyOf: [{ feature: 'TRADES', action: 'VIEW' }] },
  { prefix: '/closing-rates', anyOf: [{ feature: 'CLOSING_RATES', action: 'VIEW' }] },
  { prefix: '/file-import-rules', anyOf: [{ feature: 'FILE_IMPORT_RULES', action: 'VIEW' }] },
  { prefix: '/settlement', anyOf: [{ feature: 'SETTLEMENT', action: 'VIEW' }] },
  { prefix: '/clients', anyOf: [{ feature: 'CLIENTS', action: 'VIEW' }, { feature: 'ACCOUNT_MASTER', action: 'VIEW' }] },
  { prefix: '/brokers', anyOf: [{ feature: 'BROKERS', action: 'VIEW' }, { feature: 'ACCOUNT_MASTER', action: 'VIEW' }] },
  { prefix: '/scripts', anyOf: [{ feature: 'SCRIPTS', action: 'VIEW' }] },
  { prefix: '/exchanges', anyOf: [{ feature: 'EXCHANGES', action: 'VIEW' }] },
  { prefix: '/currencies', anyOf: [{ feature: 'CURRENCIES', action: 'VIEW' }] },
  { prefix: '/expiry-dates', anyOf: [{ feature: 'EXPIRY_DATES', action: 'VIEW' }] },
  { prefix: '/brokerage', anyOf: [{ feature: 'BROKERAGE', action: 'VIEW' }] },
  { prefix: '/account-master', anyOf: [{ feature: 'ACCOUNT_MASTER', action: 'VIEW' }] },
  { prefix: '/ledger', anyOf: [{ feature: 'LEDGER', action: 'VIEW' }] },
  { prefix: '/vouchers', anyOf: [{ feature: 'VOUCHERS', action: 'VIEW' }] },
  { prefix: '/trial-balance', anyOf: [{ feature: 'TRIAL_BALANCE', action: 'VIEW' }] },
  { prefix: '/reports', anyOf: [{ feature: 'REPORTS', action: 'VIEW' }] },
  { prefix: '/report-viewer', anyOf: [{ feature: 'REPORTS', action: 'VIEW' }] },
  { prefix: '/recycle-bin', anyOf: [{ feature: 'RECYCLE_BIN', action: 'VIEW' }] },
  { prefix: '/users', anyOf: [{ feature: 'USER_MANAGEMENT', action: 'VIEW' }] },
];

export function canAccessRoute(
  pathname: string,
  hasPermission: (feature: string, action: string) => boolean,
  isOwner: boolean
): boolean {
  if (isOwner) return true;
  const match = ROUTE_PERMISSION_MAP.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)
  );
  if (!match) return true;
  return match.anyOf.some((req) => hasPermission(req.feature, req.action));
}

export function RoutePermissionGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { isOwner, hasPermission, loading, roleName } = usePermissions();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[55vh] gap-3 text-slate-500">
        <div className="w-8 h-8 rounded-full border-2 border-[#2652C8]/20 border-t-[#2652C8] animate-spin" />
        <p className="text-xs font-medium text-slate-500">Verifying access permissions…</p>
      </div>
    );
  }

  const allowed = canAccessRoute(pathname, hasPermission, isOwner);

  if (!allowed) {
    return (
      <div className="flex items-center justify-center min-h-[65vh] p-4">
        <div className="max-w-md w-full bg-white border border-slate-200/90 rounded-2xl shadow-lg p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
              <Lock className="w-3 h-3" />
              <span>Role: {roleName}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Access Restricted</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Your current role does not have permission to view this page (<span className="font-mono text-slate-700">{pathname}</span>). Contact the application Owner if you need access.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-[#2652C8] hover:bg-[#1E42A8] text-white text-xs font-semibold transition-colors shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
