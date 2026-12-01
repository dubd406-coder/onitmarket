"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatCountdown } from "@/lib/auction";

/** Live-ticking countdown to an auction's end. Refreshes the page once when it hits zero. */
export default function Countdown({ endsAt }: { endsAt: string }) {
  const router = useRouter();
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, new Date(endsAt).getTime() - Date.now())
  );

  useEffect(() => {
    const timer = setInterval(() => {
      const next = Math.max(0, new Date(endsAt).getTime() - Date.now());
      setRemaining(next);
      if (next === 0) {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, router]);

  return (
    <span style={{ fontWeight: 900, fontSize: 20 }}>
      ⏳ {formatCountdown(remaining)}
    </span>
  );
}
