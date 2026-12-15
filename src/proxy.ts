import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Runs before each page: keeps the Supabase login session fresh by rotating
// its cookies. Page-level checks decide who may see what.
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return NextResponse.next({ request });

  // Refreshing the session must never take the site down: on any failure,
  // carry on without refreshing (the page itself checks who is signed in).
  try {
    return await refreshSession(request, url, key);
  } catch (error) {
    console.error("[proxy] session refresh failed", error);
    return NextResponse.next({ request });
  }
}

async function refreshSession(request: NextRequest, url: string, key: string) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icons/|brand/|icon.png|manifest.webmanifest|api/health).*)"],
};
