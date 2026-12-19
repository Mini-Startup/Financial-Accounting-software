'use client';

import React, { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Users, Sliders } from 'lucide-react';
import { UserManagementDashboard } from '@/components/users/UserManagementDashboard';
import { FileImportRulesManager } from '@/components/file-import-rules/FileImportRulesManager';
import { usePermissions } from '@/context/AuthPermissionsContext';
import { cn } from '@/utils/cn';

interface SettingsShellProps {
  initialTemplates: any[];
}

export function SettingsShell({ initialTemplates }: SettingsShellProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { hasFeature } = usePermissions();

  const canUsers = hasFeature('USER_MANAGEMENT');
  const canImportRules = hasFeature('FILE_IMPORT_RULES');

  const initialTab =
    searchParams?.get('tab') === 'import-rules' && canImportRules
      ? 'import-rules'
      : canUsers
      ? 'users'
      : 'import-rules';

  const [activeTab, setActiveTab] = useState<'users' | 'import-rules'>(initialTab);

  useEffect(() => {
    const param = searchParams?.get('tab');
    if (param === 'import-rules' && canImportRules) setActiveTab('import-rules');
    else if (param === 'users' && canUsers) setActiveTab('users');
  }, [searchParams, canUsers, canImportRules]);

  const switchTab = (tab: 'users' | 'import-rules') => {
    setActiveTab(tab);
    router.replace(`/settings?tab=${tab}`, { scroll: false });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Compact Tab Strip */}
      <div className="px-4 pt-3 border-b border-slate-200 bg-white flex items-center gap-1 shrink-0">
        {canUsers && (
          <button
            type="button"
            onClick={() => switchTab('users')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer',
              activeTab === 'users'
                ? 'border-[#2652C8] text-[#2652C8]'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            )}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Users &amp; Roles</span>
          </button>
        )}

        {canImportRules && (
          <button
            type="button"
            onClick={() => switchTab('import-rules')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer',
              activeTab === 'import-rules'
                ? 'border-[#2652C8] text-[#2652C8]'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            )}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>File Import Rules</span>
          </button>
        )}
      </div>

      {/* Edge-to-Edge Content */}
      <div className="flex-1 min-h-0 p-3 sm:p-4">
        {activeTab === 'users' && canUsers ? (
          <UserManagementDashboard />
        ) : canImportRules ? (
          <FileImportRulesManager initialTemplates={initialTemplates} />
        ) : (
          <div className="p-12 text-center text-sm text-slate-500">
            You do not have permission to access Settings.
          </div>
        )}
      </div>
    </div>
  );
}
