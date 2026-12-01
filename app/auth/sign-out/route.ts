import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase-server";

/** GET /auth/sign-out — signs the user out and returns to the homepage. */
export async function GET(request: Request) {
  const supabase = await getServerSupabase();
  if (supabase) {
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(new URL("/", request.url));
}
