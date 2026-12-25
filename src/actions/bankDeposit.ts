"use server";

import { db } from "@/db/db";
import {
  bankDeposits,
  depositMonthlyLimits,
  depositPersonAnnualLimits,
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  clearBankDepositCache,
  cloneMonthlyLimits,
} from "@/lib/bankDepositService";
import { deriveFinancialYearAndMonth } from "@/helpers/bankDeposit";
import type {
  CreateDepositInput,
  UpdateDepositInput,
  UpsertMonthlyLimitInput,
  UpsertAnnualLimitInput,
  CloneLimitsInput,
} from "@/types/bankDeposit";

function safeRevalidateBankDeposits(): void {
  try {
    revalidatePath("/bank-deposits");
  } catch {
    // Invariant safe fallback for non-HTTP invocation
  }
}

export async function createDepositAction(input: CreateDepositInput): Promise<{
  success: boolean;
  message: string;
  depositId?: number;
}> {
  try {
    if (!input.personBankAccountId || input.amount <= 0 || !input.depositDate) {
      return {
        success: false,
        message: "Please provide a valid account, deposit date, and amount.",
      };
    }

    const { financialYear, month } = deriveFinancialYearAndMonth(
      input.depositDate
    );

    const inserted = await db
      .insert(bankDeposits)
      .values({
        personBankAccountId: input.personBankAccountId,
        depositDate: input.depositDate,
        financialYear,
        month,
        amount: input.amount,
        comment: input.comment?.trim() || null,
      })
      .returning({ id: bankDeposits.id });

    clearBankDepositCache();
    safeRevalidateBankDeposits();

    return {
      success: true,
      message: "Deposit transaction recorded successfully.",
      depositId: inserted[0]?.id,
    };
  } catch (error) {
    console.error("[createDepositAction error]", error);
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to record deposit.",
    };
  }
}

export async function updateDepositAction(input: UpdateDepositInput): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    if (
      !input.id ||
      !input.personBankAccountId ||
      input.amount <= 0 ||
      !input.depositDate
    ) {
      return {
        success: false,
        message: "Invalid transaction update data.",
      };
    }

    const { financialYear, month } = deriveFinancialYearAndMonth(
      input.depositDate
    );

    await db
      .update(bankDeposits)
      .set({
        personBankAccountId: input.personBankAccountId,
        depositDate: input.depositDate,
        financialYear,
        month,
        amount: input.amount,
        comment: input.comment?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(bankDeposits.id, input.id));

    clearBankDepositCache();
    safeRevalidateBankDeposits();

    return {
      success: true,
      message: "Deposit transaction updated successfully.",
    };
  } catch (error) {
    console.error("[updateDepositAction error]", error);
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to update deposit.",
    };
  }
}

export async function deleteDepositAction(id: number): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    if (!id) {
      return { success: false, message: "Invalid transaction ID." };
    }

    await db.delete(bankDeposits).where(eq(bankDeposits.id, id));

    clearBankDepositCache();
    safeRevalidateBankDeposits();

    return {
      success: true,
      message: "Deposit transaction deleted successfully.",
    };
  } catch (error) {
    console.error("[deleteDepositAction error]", error);
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to delete deposit.",
    };
  }
}

export async function upsertMonthlyLimitAction(
  input: UpsertMonthlyLimitInput
): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    if (
      !input.personBankAccountId ||
      !input.financialYear ||
      input.month < 1 ||
      input.month > 12 ||
      input.monthlyLimit < 0
    ) {
      return { success: false, message: "Invalid limit parameters." };
    }

    await db
      .insert(depositMonthlyLimits)
      .values({
        personBankAccountId: input.personBankAccountId,
        financialYear: input.financialYear,
        month: input.month,
        monthlyLimit: input.monthlyLimit,
      })
      .onConflictDoUpdate({
        target: [
          depositMonthlyLimits.personBankAccountId,
          depositMonthlyLimits.financialYear,
          depositMonthlyLimits.month,
        ],
        set: {
          monthlyLimit: input.monthlyLimit,
          updatedAt: new Date(),
        },
      });

    clearBankDepositCache();
    safeRevalidateBankDeposits();

    return {
      success: true,
      message: "Monthly deposit limit saved successfully.",
    };
  } catch (error) {
    console.error("[upsertMonthlyLimitAction error]", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to save monthly limit.",
    };
  }
}

export async function upsertAnnualLimitAction(
  input: UpsertAnnualLimitInput
): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    if (
      !input.personId ||
      !input.financialYear ||
      input.annualTargetLimit < 0
    ) {
      return { success: false, message: "Invalid annual target parameters." };
    }

    await db
      .insert(depositPersonAnnualLimits)
      .values({
        personId: input.personId,
        financialYear: input.financialYear,
        annualTargetLimit: input.annualTargetLimit,
      })
      .onConflictDoUpdate({
        target: [
          depositPersonAnnualLimits.personId,
          depositPersonAnnualLimits.financialYear,
        ],
        set: {
          annualTargetLimit: input.annualTargetLimit,
          updatedAt: new Date(),
        },
      });

    clearBankDepositCache();
    safeRevalidateBankDeposits();

    return {
      success: true,
      message: "Annual target limit saved successfully.",
    };
  } catch (error) {
    console.error("[upsertAnnualLimitAction error]", error);
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to save annual limit.",
    };
  }
}

export async function cloneMonthlyLimitsAction(
  input: CloneLimitsInput
): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    if (!input.sourceFY || !input.targetFY) {
      return { success: false, message: "Source and Target FY are required." };
    }

    await cloneMonthlyLimits(input.sourceFY, input.targetFY);

    safeRevalidateBankDeposits();

    return {
      success: true,
      message: `Successfully copied limits from ${input.sourceFY} to ${input.targetFY}.`,
    };
  } catch (error) {
    console.error("[cloneMonthlyLimitsAction error]", error);
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to clone limits.",
    };
  }
}
