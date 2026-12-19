import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { readStorageConfig } from "@/server/config";
import { createNeonStores } from "@/server/db/neon-guard-store";
import { getPublicReport } from "@/server/reports/service";

/**
 * Public read of a saved report. Returns only the fields in PublicReport: the sanitised
 * workload, the stored results and sources, the catalogue version and creation time. Lead
 * details live in another table and are never read here.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/reports/[id]">) {
  const { id } = await ctx.params;
  const storage = readStorageConfig(process.env);
  if (!storage.enabled) {
    return NextResponse.json({ status: "error", message: "Saved reports aren't available right now." }, { status: 503 });
  }
  const report = await getPublicReport(id, createNeonStores(storage.config.DATABASE_URL).reports);
  if (!report) {
    return NextResponse.json({ status: "error", message: "Report not found." }, { status: 404 });
  }
  // Saved reports never change, so they can be cached; the id is the only access control.
  return NextResponse.json(
    { status: "ok", report },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=86400", "X-Robots-Tag": "noindex" } },
  );
}
