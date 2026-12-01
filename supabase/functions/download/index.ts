// download
// The link inside every email points here: .../functions/v1/download?t=<personal token>
// It checks the order is paid (or a free trial), then sends the buyer to a private file link
// that works for only 2 minutes. The email link itself keeps working for repeat downloads (up to the limit).
//
// Optional secret: SITE_URL
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://dearchapters.github.io/dear-chapters-website").replace(/\/$/, "");

// Supabase shows HTML from functions as plain text, so problems are shown on the website instead.
const problem = (reason: "invalid" | "notpaid" | "limit" | "unavailable") =>
  new Response(null, { status: 302, headers: { Location: `${SITE_URL}/thanks.html?d=${reason}`, "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(token)) return problem("invalid");

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: order } = await supabase.from("orders").select("*").eq("download_token", token).maybeSingle();
  if (!order || order.status !== "paid") return problem("notpaid");

  const kind = new URL(req.url).searchParams.get("f") === "tutorial" ? "tutorial" : "planner";
  // Each file (planner, tutorial) can be downloaded up to MAX_PER_FILE times per order.
  const MAX_PER_FILE = Number(Deno.env.get("MAX_DOWNLOADS_PER_FILE") ?? "3");
  const countColumn = kind === "tutorial" ? "tutorial_downloads" : "planner_downloads";
  if ((order[countColumn] ?? 0) >= MAX_PER_FILE) return problem("limit");

  const { data: file } = await supabase.from("product_files").select("file_path, label").eq("product", order.product).eq("edition", order.edition).eq("kind", kind).maybeSingle();
  if (!file) return problem("unavailable");

  const ext = file.file_path.includes(".") ? file.file_path.slice(file.file_path.lastIndexOf(".")) : "";
  const downloadName = file.label.replace(/[^\w\- ,]/g, "") + ext;

  const { data: signed, error } = await supabase.storage.from("planners").createSignedUrl(file.file_path, 120, { download: downloadName });
  if (error || !signed?.signedUrl) {
    console.error("signed url failed", file.file_path, error);
    return problem("unavailable");
  }

  await supabase.from("orders").update({ download_count: order.download_count + 1, [countColumn]: (order[countColumn] ?? 0) + 1 }).eq("id", order.id);
  return new Response(null, { status: 302, headers: { Location: signed.signedUrl, "Cache-Control": "no-store" } });
});
