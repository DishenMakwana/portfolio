export interface CashFlow {
  amount: number;
  date: Date;
}

export interface FifoTransactionLike {
  id?: number;
  date: string;
  type: string;
  transactionType?: string | null;
  units?: number | null;
  nav?: number | null;
  amount?: number | null;
  stampDuty?: number | null;
  folioNo?: string | null;
  memberId?: number | null;
  schemeId?: number | null;
}

export interface FifoOpenLot {
  id: number;
  date: string;
  type: string;
  transactionType: string | null;
  originalUnits: number;
  remainingUnits: number;
  nav: number;
  costWithStampDuty: number;
}
