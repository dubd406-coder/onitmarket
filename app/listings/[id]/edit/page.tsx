"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import { DEMO_CATEGORIES } from "@/lib/demo-data";
import type { Category, Listing } from "@/lib/types";
import ListingForm from "@/components/ListingForm";

export default function EditListingPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [categories, setCategories] = useState<Category[]>(DEMO_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = getBrowserSupabase();
      if (!supabase) {
        setError("Supabase isn't connected yet — see SETUP.md to connect it.");
        setLoading(false);
        return;
      }
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.push("/auth/sign-in");
        return;
      }
      const [{ data: listingRow }, { data: categoryRows }] = await Promise.all([
        supabase
          .from("listings")
          .select("*, category:categories(*), seller:profiles!listings_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), photos:listing_photos(*)")
          .eq("id", params.id)
          .single(),
        supabase.from("categories").select("*").order("name"),
      ]);
      if (!listingRow) {
        setError("Listing not found.");
      } else if (listingRow.seller_id !== userData.user.id) {
        setError("You can only edit your own listings.");
      } else {
        setListing(listingRow as unknown as Listing);
      }
      if (categoryRows && categoryRows.length > 0)
        setCategories(categoryRows as unknown as Category[]);
      setLoading(false);
    }
    load();
  }, [params.id, router]);

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Edit listing</div>
          <h2>{listing ? listing.title : "Edit your listing"}</h2>
        </div>
        {loading && <p className="muted">Loading…</p>}
        {error && <p className="form-error">{error}</p>}
        {!loading && !error && listing && (
          <ListingForm categories={categories} existing={listing} />
        )}
      </div>
    </section>
  );
}
