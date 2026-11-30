// bayarcash-callback
// Bayarcash calls this address (server to server) after every payment attempt.
// It checks the message is genuine, marks the order paid, and emails the download link.
//
// Secrets: BAYARCASH_API_SECRET_KEY, BREVO_API_KEY, SENDER_EMAIL
// Optional: SENDER_NAME, REPLY_TO_EMAIL, BAYARCASH_SUCCESS_STATUS (default "3")
import { createClient } from "npm:@supabase/supabase-js@2";

const SUCCESS_STATUS = Deno.env.get("BAYARCASH_SUCCESS_STATUS") ?? "3"; // 3 = successful in Bayarcash

// The fields Bayarcash signs in a transaction callback.
const SIGNED_FIELDS = [
  "record_type", "transaction_id", "exchange_reference_number", "exchange_transaction_id", "order_number",
  "currency", "amount", "payer_name", "payer_email", "payer_bank_name", "status", "status_description", "datetime",
];

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string) {
  a = a.toLowerCase(); b = b.toLowerCase();
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function emailHtml(name: string, label: string, link: string, orderNumber: string, tutorialLink: string) {
  return `<!doctype html><html><body style="margin:0;background:#F5F0E9;font-family:Arial,Helvetica,sans-serif;color:#493B3D">
<div style="max-width:560px;margin:0 auto;padding:40px 24px">
<p style="letter-spacing:4px;font-size:12px;color:#754C50;margin:0 0 28px">DEAR CHAPTERS</p>
<h1 style="font-family:Georgia,serif;font-weight:400;font-size:32px;line-height:1.2;margin:0 0 18px">Your planner is ready, ${esc(name)}.</h1>
<p style="font-size:16px;line-height:1.7;margin:0 0 8px">Thank you so much. Here is your download:</p>
<p style="font-size:16px;line-height:1.7;margin:0 0 26px"><strong>${esc(label)}</strong></p>
<p style="margin:0 0 30px"><a href="${link}" style="background:#754C50;color:#F5F0E9;text-decoration:none;padding:15px 28px;font-size:14px;letter-spacing:1px">DOWNLOAD YOUR PLANNER</a></p>
<p style="font-size:14px;line-height:1.7;margin:0 0 24px">New to digital planning? Here is your <a href="${tutorialLink}" style="color:#754C50">step-by-step tutorial (PDF)</a>.</p>
<p style="font-size:14px;line-height:1.7;color:#766864;margin:0 0 10px">Import the file into a compatible digital note-taking app on your iPad or tablet to begin. It is designed primarily for landscape use.</p>
<p style="font-size:14px;line-height:1.7;color:#766864;margin:0 0 10px">This link is personal to you, so please do not share it. If the button does not work, copy this address into your browser:<br><span style="word-break:break-all">${link}</span></p>
<p style="font-size:14px;line-height:1.7;color:#766864;margin:0 0 28px">Need help? Just reply to this email.</p>
<p style="font-family:Georgia,serif;font-style:italic;font-size:18px;color:#754C50;margin:0 0 30px">With love, Dear Chapters</p>
<p style="font-size:11px;color:#9A8E8A;margin:0">Order ${esc(orderNumber)}</p>
</div></body></html>`;
}

async function sendEmail(to: string, toName: string, subject: string, html: string) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": Deno.env.get("BREVO_API_KEY")!, "content-type": "application/json", "accept": "application/json" },
    body: JSON.stringify({
      sender: { name: Deno.env.get("SENDER_NAME") ?? "Dear Chapters", email: Deno.env.get("SENDER_EMAIL")! },
      replyTo: { email: Deno.env.get("REPLY_TO_EMAIL") ?? Deno.env.get("SENDER_EMAIL")! },
      to: [{ email: to, name: toName }],
      subject,
      htmlContent: html,
    }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("OK", { status: 200 });

  // Bayarcash may send form data or JSON: accept both.
  let payload: Record<string, string> = {};
  try {
    const type = req.headers.get("content-type") ?? "";
    if (type.includes("application/json")) {
      const j = await req.json();
      for (const [k, v] of Object.entries(j ?? {})) payload[k] = v == null ? "" : String(v);
    } else {
      const form = await req.formData();
      for (const [k, v] of form.entries()) payload[k] = String(v);
    }
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const secret = Deno.env.get("BAYARCASH_API_SECRET_KEY");
  if (!secret) { console.error("BAYARCASH_API_SECRET_KEY missing"); return new Response("Server error", { status: 500 }); }

  const signed: Record<string, string> = {};
  for (const k of SIGNED_FIELDS) signed[k] = payload[k] ?? "";
  const expected = await hmacHex(secret, Object.keys(signed).sort().map((k) => signed[k]).join("|"));
  const verified = typeof payload.checksum === "string" && sameText(expected, payload.checksum);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Keep every notification so you can see exactly what Bayarcash sent.
  await supabase.from("payment_events").insert({ verified, order_number: payload.order_number ?? null, payload });

  // Not genuine: tell Bayarcash we got it, but do nothing.
  if (!verified) { console.error("Checksum mismatch for order", payload.order_number); return new Response("OK", { status: 200 }); }

  const { data: order } = await supabase.from("orders").select("*").eq("order_number", payload.order_number).maybeSingle();
  if (!order || order.product !== "full") return new Response("OK", { status: 200 });

  // The amount paid must match the order (guards against a changed amount).
  if (Math.abs(Number(payload.amount) - Number(order.amount)) > 0.001) {
    console.error("Amount mismatch", payload.amount, order.amount);
    return new Response("OK", { status: 200 });
  }

  if (payload.status === SUCCESS_STATUS) {
    if (order.status !== "paid") {
      await supabase.from("orders").update({ status: "paid", paid_at: new Date().toISOString(), bayarcash_ref: payload.transaction_id ?? null }).eq("id", order.id);
    }
    if (!order.emailed_at) {
      try {
        const { data: file } = await supabase.from("product_files").select("label").eq("product", "full").eq("edition", order.edition).eq("kind", "planner").maybeSingle();
        const link = `${Deno.env.get("SUPABASE_URL")}/functions/v1/download?t=${order.download_token}`;
        const tutorialLink = link + "&f=tutorial";
        await sendEmail(order.email, order.name, "Your Dear Chapters planner", emailHtml(order.name, file?.label ?? "Dear Chapters 2027 Planner", link, order.order_number, tutorialLink));
        await supabase.from("orders").update({ emailed_at: new Date().toISOString() }).eq("id", order.id);
      } catch (err) {
        // The order stays "paid" with no emailed_at. Bayarcash's next notification, or you, can resend it.
        console.error("Email failed for", order.order_number, err);
      }
    }
  } else if (order.status === "pending") {
    await supabase.from("orders").update({ status: "failed" }).eq("id", order.id);
  }

  return new Response("OK", { status: 200 });
});
