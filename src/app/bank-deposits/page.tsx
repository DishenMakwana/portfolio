import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import BankDepositLoader from "@/components/bank-deposit/BankDepositLoader";
import type { BankDepositsPageProps } from "@/types/bankDeposit";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Bank Deposit Management",
  description:
    "Multi-Financial-Year Bank Deposit Management & Monthly Limit Tracker across accounts.",
};

export default function BankDepositsPage({
  searchParams,
}: BankDepositsPageProps) {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Bank Deposits"
          subtitle="Calculating monthly limits, accounts & ledger balances..."
          variant="page"
        />
      }
    >
      <BankDepositLoader searchParams={searchParams} />
    </Suspense>
  );
}
