import { redirect } from "next/navigation";
import { getCurrentUser, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { DEMO_CATEGORIES } from "@/lib/demo-data";
import type { Category } from "@/lib/types";
import ListingForm from "@/components/ListingForm";

export const dynamic = "force-dynamic";

export default async function NewListingPage() {
  const user = await getCurrentUser();
  if (!isSupabaseConfigured()) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>List an item</h2>
          <div className="notice">
            Supabase isn&apos;t connected yet, so listings can&apos;t be saved.
            Follow SETUP.md to connect the backend, then come back here.
          </div>
        </div>
      </section>
    );
  }
  if (!user) redirect("/auth/sign-in");

  let categories: Category[] = DEMO_CATEGORIES;
  const supabase = (await getServerSupabase())!;
  const { data } = await supabase.from("categories").select("*").order("name");
  if (data && data.length > 0) categories = data as unknown as Category[];

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Create a listing</div>
          <h2>List an item, service, or trade</h2>
          <p className="muted">
            Describe what you&apos;re offering and how you want to make the
            deal — fixed price, timed auction, barter, or work exchange.
          </p>
        </div>
        <ListingForm categories={categories} />
      </div>
    </section>
  );
}
