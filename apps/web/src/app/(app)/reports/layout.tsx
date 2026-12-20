import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Financial Reports | FinTrack',
  description: 'Executive financial reporting: Net Position, Settlement Audit, and Financial Settlement Sheet.',
};

export default function ReportsRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="w-full flex flex-col gap-5">{children}</div>;
}
