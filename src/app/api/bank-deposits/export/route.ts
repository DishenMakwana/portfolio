import { NextResponse, type NextRequest } from "next/server";
import { getBankDepositDashboardData } from "@/lib/bankDepositService";
import { generateDepositExportWorkbookBuffer } from "@/lib/bankDepositExcelService";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const fy = searchParams.get("fy") || "2026-27";
    const rawMonth = searchParams.get("month");
    const month =
      rawMonth && !isNaN(parseInt(rawMonth, 10))
        ? parseInt(rawMonth, 10)
        : null;

    const dashboardData = await getBankDepositDashboardData(fy, month);
    const buffer = await generateDepositExportWorkbookBuffer(dashboardData);

    const safeFyName = fy.replace(/[^a-zA-Z0-9_-]/g, "_");
    const filename = `Bank_Deposits_FY${safeFyName}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("[API Bank Deposit Export Error]", error);
    return NextResponse.json(
      { error: "Failed to generate Excel export." },
      { status: 500 }
    );
  }
}
