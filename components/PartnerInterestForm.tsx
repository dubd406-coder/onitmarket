"use client";
import { useState } from "react";

export default function PartnerInterestForm() {
  const [status, setStatus] = useState("");
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = Object.fromEntries(fd.entries());
    setStatus("Saving…");
    const res = await fetch("/api/partner-interest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    setStatus(res.ok ? "Got it — we'll contact you about becoming a partner." : (data.error ?? "Something went wrong."));
    if (res.ok) e.currentTarget.reset();
  }
  const input = { display: "block", width: "100%", margin: "8px 0", padding: 10 } as const;
  return (
    <form onSubmit={onSubmit} style={{ maxWidth: 520 }}>
      <input name="business_name" placeholder="Business name" required style={input} />
      <input name="contact_name" placeholder="Your name" style={input} />
      <input name="email" type="email" placeholder="Email" required style={input} />
      <input name="phone" placeholder="Phone" style={input} />
      <input name="city" placeholder="City" style={input} />
      <select name="category" style={input} defaultValue="other">
        <option value="restaurants">Restaurant</option>
        <option value="groceries">Grocery</option>
        <option value="hardware">Hardware</option>
        <option value="sports">Sports</option>
        <option value="powersports">ATV / Powersports</option>
        <option value="marine">Marine / Boats</option>
        <option value="vehicles">Vehicles</option>
        <option value="toys">Toys</option>
        <option value="lawn-garden">Lawn & Garden</option>
        <option value="fishing-outdoor">Fishing & Outdoor</option>
        <option value="daily-necessities">Daily Necessities</option>
        <option value="other">Other</option>
      </select>
      <select name="delivery_mode" style={input} defaultValue="mixed">
        <option value="own_drivers">We have our own drivers</option>
        <option value="onit_courier">Use On It couriers</option>
        <option value="pickup_only">Pickup only</option>
        <option value="carrier">Carrier shipping</option>
        <option value="mixed">Mix / not sure yet</option>
      </select>
      <textarea name="message" placeholder="Anything we should know?" style={input} />
      <button className="btn" type="submit">Become a Partner</button>
      {status && <p>{status}</p>}
    </form>
  );
}
