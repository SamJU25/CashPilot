import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Loan & MCA True APR Checker · CashPilot',
  description:
    'Convert factor-rate business loans and merchant cash advances into true annualized APR and total fee cost.',
};

export default function AprCheckerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
