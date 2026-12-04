import type { Metadata } from 'next';
import { FileImportRulesManager } from '@/components/file-import-rules/FileImportRulesManager';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'File Import Rules | BizzMate Accounting',
  description: 'Manage CSV file import templates, dynamic column mappings, and chargeable rules.',
};

export const dynamic = 'force-dynamic';

export default async function FileImportRulesPage() {
  const templates = await safeServerFetch('/file-import-templates', []);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <FileImportRulesManager initialTemplates={Array.isArray(templates) ? templates : []} />
    </div>
  );
}
