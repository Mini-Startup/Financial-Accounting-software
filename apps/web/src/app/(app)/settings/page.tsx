import type { Metadata } from 'next';
import { Suspense } from 'react';
import { safeServerFetch } from '@/utils/serverApi';
import { SettingsShell } from '@/components/settings/SettingsShell';

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Manage users, roles, permissions, and file import rules in FinTrack.',
};

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const templates = await safeServerFetch('/file-import-templates', []);

  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading settings...</div>}>
      <SettingsShell initialTemplates={Array.isArray(templates) ? templates : []} />
    </Suspense>
  );
}
