// create-checkout
// Called by the website when someone chooses an edition and clicks "Pay".
// Saves a pending order, asks Bayarcash for a payment page, and returns its address.
//
// Secrets this function needs (Supabase > Edge Functions > Secrets):
//   BAYARCASH_PORTAL_KEY, BAYARCASH_API_TOKEN, BAYARCASH_API_SECRET_KEY, BAYARCASH_API_BASE
// Optional: SITE_URL, SITE_ORIGIN, FULL_PRICE
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://dearchapters.github.io/dear-chapters-website").replace(/\/$/, "");
const SITE_ORIGIN = Deno.env.get("SITE_ORIGIN") ?? new URL(SITE_URL).origin;
const FULL_PRICE = Deno.env.get("FULL_PRICE") ?? "59.90"; // set here, never taken from the browser
const EDITIONS = ["og", "minimalist", "coquette", "luxury"];

const cors = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Bayarcash checksum: sort the fields by name, join the values with "|", HMAC-SHA256 with the API secret key.
async function checksumOf(fields: Record<string, string>, secret: string) {
  const keys = Object.keys(fields).sort();
  return hmacHex(secret, keys.map((k) => fields[k]).join("|"));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  let input: any;
  try { input = await req.json(); } catch { return reply({ error: "Invalid request" }, 400); }

  const name = String(input?.name ?? "").trim().slice(0, 150);
  const email = String(input?.email ?? "").trim().toLowerCase();
  const edition = String(input?.edition ?? "");

  if (!name) return reply({ error: "Please enter your name." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 250) return reply({ error: "Please enter a valid email address." }, 400);
  if (!EDITIONS.includes(edition)) return reply({ error: "Please choose one edition." }, 400);

  const portalKey = Deno.env.get("BAYARCASH_PORTAL_KEY");
  const apiToken = Deno.env.get("BAYARCASH_API_TOKEN");
  const secretKey = Deno.env.get("BAYARCASH_API_SECRET_KEY");
  const apiBase = (Deno.env.get("BAYARCASH_API_BASE") ?? "").replace(/\/$/, "");
  if (!portalKey || !apiToken || !secretKey || !apiBase) {
    console.error("Missing Bayarcash secrets");
    return reply({ error: "Payments are not set up yet." }, 503);
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const orderNumber = "DC" + crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();

  const { error: insertError } = await supabase.from("orders").insert({
    order_number: orderNumber, product: "full", edition, name, email, amount: FULL_PRICE, status: "pending",
  });
  if (insertError) {
    console.error("order insert failed", insertError);
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }

  // Payment channel 1 = FPX online banking. Always sent, so the signed checksum is unambiguous.
  const intent: Record<string, string> = {
    payment_channel: Deno.env.get("BAYARCASH_PAYMENT_CHANNEL") ?? "1",
    order_number: orderNumber,
    amount: FULL_PRICE,
    payer_name: name,
    payer_email: email,
  };
  const body = {
    portal_key: portalKey,
    ...intent,
    return_url: `${SITE_URL}/thanks.html?order=${orderNumber}`,
    callback_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/bayarcash-callback`,
    checksum: await checksumOf(intent, secretKey),
  };

  let data: any;
  try {
    const res = await fetch(`${apiBase}/payment-intents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json", "Authorization": `Bearer ${apiToken}` },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
    if (!res.ok) {
      console.error("Bayarcash refused the payment intent", res.status, text);
      return reply({ error: "We could not start the payment. Please try again in a moment." }, 502);
    }
  } catch (err) {
    console.error("Bayarcash request failed", err);
    return reply({ error: "We could not reach the payment page. Please try again." }, 502);
  }

  const url = data?.url ?? data?.data?.url ?? data?.payment_url;
  if (!url) {
    console.error("No payment URL in Bayarcash response", JSON.stringify(data));
    return reply({ error: "We could not start the payment. Please try again." }, 502);
  }

  return reply({ url });
});
