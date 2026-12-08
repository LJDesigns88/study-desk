// Study Desk — start a subscription, or manage one.
// "checkout" sends the person to Stripe's checkout page: $7.99 a month with a
// 7-day free trial (card required). One trial per account.
// "portal" sends them to Stripe's page to cancel or change their card.
//
// Deploy: Edge Functions > Deploy a new function > Via Editor, name "billing",
// paste this file, Deploy, then turn OFF "Enforce JWT verification".
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_ID, SITE_URL (your site's address,
// for example https://studydeskapp.com), optional TRIAL_DAYS (default 7).
import Stripe from "npm:stripe@17.7.0";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { httpClient: Stripe.createFetchHttpClient() });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: { message: "POST only" } }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json({ error: { message: "Sign in first." } }, 401);

  let body: any = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/+$/, "");
  if (!site) return json({ error: { message: "SITE_URL is not set on the server." } }, 500);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: sub } = await admin.from("subscriptions")
    .select("plan,status,provider_customer_id,used_trial").eq("user_id", user.id).maybeSingle();

  try {
    if (body.action === "checkout") {
      if (body.consent !== true) return json({ error: { message: "A parent or guardian has to agree first." } }, 400);
      if (sub && sub.plan !== "free" && (sub.status === "active" || sub.status === "trialing")) {
        return json({ error: { message: "You already have Plus." } }, 409);
      }
      let customer = sub?.provider_customer_id as string | undefined;
      if (!customer) {
        const c = await stripe.customers.create({ email: user.email ?? undefined, metadata: { user_id: user.id } });
        customer = c.id;
        await admin.from("subscriptions").upsert({
          user_id: user.id, plan: sub?.plan ?? "free", status: sub?.status ?? "none",
          provider_customer_id: customer, updated_at: new Date().toISOString(),
        });
      }
      const trialDays = Number(Deno.env.get("TRIAL_DAYS") ?? "7");
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer,
        client_reference_id: user.id,
        line_items: [{ price: Deno.env.get("STRIPE_PRICE_ID")!, quantity: 1 }],
        payment_method_collection: "always",
        allow_promotion_codes: true,
        subscription_data: {
          metadata: { user_id: user.id },
          ...(!sub?.used_trial && trialDays > 0 ? { trial_period_days: trialDays } : {}),
        },
        success_url: site + "/?checkout=success",
        cancel_url: site + "/?checkout=cancel",
      });
      return json({ url: session.url });
    }
    if (body.action === "portal") {
      if (!sub?.provider_customer_id) return json({ error: { message: "No subscription yet." } }, 400);
      const p = await stripe.billingPortal.sessions.create({ customer: sub.provider_customer_id, return_url: site + "/" });
      return json({ url: p.url });
    }
    return json({ error: { message: "unknown action" } }, 400);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Stripe error";
    return json({ error: { message: msg } }, 502);
  }
});
