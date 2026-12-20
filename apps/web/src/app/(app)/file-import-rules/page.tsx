import type { Metadata } from 'next';
import { FileImportRulesManager } from '@/components/file-import-rules/FileImportRulesManager';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'File Import Rules | FinTrack',
  description: 'Manage CSV file import templates, dynamic column mappings, and chargeable rules.',
};

export const dynamic = 'force-dynamic';

export default async function FileImportRulesPage() {
  const templates = await safeServerFetch('/file-import-templates', []);

  return (
    <div className="p-3 sm:p-4 w-full space-y-4">
      <FileImportRulesManager initialTemplates={Array.isArray(templates) ? templates : []} />
    </div>
  );
}
