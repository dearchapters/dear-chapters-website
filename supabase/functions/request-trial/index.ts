// request-trial
// Called by the website when someone asks for the free Trial Edition.
// Saves the request, emails a personal download link, and (if they tick the box) adds them to the mailing list.
//
// Secrets: BREVO_API_KEY, SENDER_EMAIL
// Optional: SENDER_NAME, REPLY_TO_EMAIL, SITE_ORIGIN, SITE_URL
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://dearchapters.github.io/dear-chapters-website").replace(/\/$/, "");
const SITE_ORIGIN = Deno.env.get("SITE_ORIGIN") ?? new URL(SITE_URL).origin;

const cors = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function emailHtml(name: string, label: string, link: string, tutorialLink: string) {
  return `<!doctype html><html><body style="margin:0;background:#F5F0E9;font-family:Arial,Helvetica,sans-serif;color:#493B3D">
<div style="max-width:560px;margin:0 auto;padding:40px 24px">
<p style="letter-spacing:4px;font-size:12px;color:#754C50;margin:0 0 28px">DEAR CHAPTERS</p>
<h1 style="font-family:Georgia,serif;font-weight:400;font-size:32px;line-height:1.2;margin:0 0 18px">Your free trial is here, ${esc(name)}.</h1>
<p style="font-size:16px;line-height:1.7;margin:0 0 8px">Thank you for trying Dear Chapters. Here is your download:</p>
<p style="font-size:16px;line-height:1.7;margin:0 0 26px"><strong>${esc(label)}</strong></p>
<p style="margin:0 0 30px"><a href="${link}" style="background:#754C50;color:#F5F0E9;text-decoration:none;padding:15px 28px;font-size:14px;letter-spacing:1px">DOWNLOAD THE TRIAL</a></p>
<p style="font-size:14px;line-height:1.7;margin:0 0 24px">New to digital planning? Here is your <a href="${tutorialLink}" style="color:#754C50">step-by-step tutorial (PDF)</a>.</p>
<p style="font-size:14px;line-height:1.7;color:#766864;margin:0 0 10px">Import the file into a compatible digital note-taking app on your iPad or tablet to begin. It is designed primarily for landscape use.</p>
<p style="font-size:14px;line-height:1.7;color:#766864;margin:0 0 10px">If the button does not work, copy this address into your browser:<br><span style="word-break:break-all">${link}</span></p>
<p style="font-size:14px;line-height:1.7;color:#766864;margin:0 0 28px">We hope you love it. Just reply to this email if you need anything.</p>
<p style="font-family:Georgia,serif;font-style:italic;font-size:18px;color:#754C50;margin:0">With love, Dear Chapters</p>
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
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  let input: any;
  try { input = await req.json(); } catch { return reply({ error: "Invalid request" }, 400); }

  // Spam trap: real visitors never fill this in.
  if (input?.company) return reply({ ok: true });

  const name = String(input?.name ?? "").trim().slice(0, 150);
  const email = String(input?.email ?? "").trim().toLowerCase();
  const joinList = input?.join_list === true;
  const edition = String(input?.edition ?? "");
  if (!["og", "minimalist", "coquette", "luxury"].includes(edition)) return reply({ error: "Please choose an edition." }, 400);

  if (!name) return reply({ error: "Please enter your name." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 250) return reply({ error: "Please enter a valid email address." }, 400);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // One trial per email. A second request simply re-sends the same link (at most once every 5 minutes).
  let { data: order } = await supabase.from("orders").select("*").eq("product", "trial").eq("email", email).maybeSingle();

  if (!order) {
    const orderNumber = "TR" + crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
    const { data: created, error } = await supabase.from("orders").insert({
      order_number: orderNumber, product: "trial", edition, name, email, amount: 0,
      status: "paid", paid_at: new Date().toISOString(),
    }).select("*").single();
    if (error || !created) {
      console.error("trial insert failed", error);
      return reply({ error: "Something went wrong. Please try again." }, 500);
    }
    order = created;
  }

  if (joinList) {
    await supabase.from("subscribers").upsert(
      { email, name, wants_launch: true, wants_love_letter: true, source: "trial" },
      { onConflict: "email", ignoreDuplicates: true },
    );
  }

  const recentlySent = order.emailed_at && Date.now() - new Date(order.emailed_at).getTime() < 5 * 60 * 1000;
  if (!recentlySent) {
    try {
      const { data: file } = await supabase.from("product_files").select("label").eq("product", "trial").eq("edition", order.edition).eq("kind", "planner").maybeSingle();
      const link = `${Deno.env.get("SUPABASE_URL")}/functions/v1/download?t=${order.download_token}`;
      await sendEmail(email, order.name, "Your free Dear Chapters trial", emailHtml(order.name, file?.label ?? "Dear Chapters Trial Edition", link, link + "&f=tutorial"));
      await supabase.from("orders").update({ emailed_at: new Date().toISOString() }).eq("id", order.id);
    } catch (err) {
      console.error("Trial email failed", err);
      return reply({ error: "We could not send the email. Please try again in a moment." }, 502);
    }
  }

  return reply({ ok: true });
});
