// Edge function for the ACCOUNTS project. Name it "buy-item".
// Secrets to add: LIVE_URL and LIVE_ANON_KEY (from the live project).
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const env = (name: string) => Deno.env.get(name)!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  // Who is buying: taken from the verified token, never from the request body.
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const auth = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"));
  const { data: { user } } = await auth.auth.getUser(token);
  if (!user) return reply({ error: "Sign in first" }, 401);

  const body = await req.json().catch(() => null);
  if (typeof body?.skinId !== "string") return reply({ error: "Missing skin" }, 400);

  // Price and availability come from today's shop on the live project.
  const live = createClient(env("LIVE_URL"), env("LIVE_ANON_KEY"));
  const { data: shop, error: shopError } = await live.rpc("get_today_shop");
  if (shopError) return reply({ error: "Shop unavailable" }, 502);
  const item = shop.find((row: { skin_id: string }) => row.skin_id === body.skinId);
  if (!item) return reply({ error: "That item is not in the shop today" }, 400);

  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const { error } = await admin.rpc("grant_purchase", { p_user: user.id, p_skin: item.skin_id, p_price: item.price });
  if (error) return reply({ error: error.message }, 400);

  return reply({ ok: true });
});
