import { NextResponse, type NextRequest } from "next/server";
import { normaliseReferralCode } from "@/lib/signup";

// Personal invite links: /r/ABC2345 -> the join page with the code attached.
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/r/[code]">,
) {
  const { code } = await ctx.params;
  const url = new URL("/join", request.url);
  const normalised = normaliseReferralCode(code);
  if (normalised) url.searchParams.set("ref", normalised);
  return NextResponse.redirect(url);
}
