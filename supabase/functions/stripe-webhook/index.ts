// Study Desk — Stripe tells this function when a trial starts, a payment goes
// through, a card fails, or someone cancels. It is the only thing that
// changes a person's plan.
//
// Deploy: Edge Functions > Deploy a new function > Via Editor, name
// "stripe-webhook", paste this file, Deploy, then turn OFF "Enforce JWT
// verification" (Stripe cannot sign in; the signature check below replaces it).
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET.
// In Stripe: Developers > Webhooks > Add endpoint
//   https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook
//   events: customer.subscription.created, customer.subscription.updated,
//           customer.subscription.deleted
import Stripe from "npm:stripe@17.7.0";
import { createClient } from "jsr:@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { httpClient: Stripe.createFetchHttpClient() });
const crypto = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req) => {
  const signature = req.headers.get("Stripe-Signature");
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature ?? "", Deno.env.get("STRIPE_WEBHOOK_SECRET")!, undefined, crypto);
  } catch {
    return new Response("bad signature", { status: 400 });
  }

  if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted") {
    const s = event.data.object as Stripe.Subscription;
    const userId = s.metadata?.user_id;
    if (userId) {
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      // current_period_end moved onto subscription items in newer Stripe API versions.
      const end = (s as any).current_period_end ?? (s.items?.data?.[0] as any)?.current_period_end ?? null;
      const live = ["trialing", "active", "past_due"].includes(s.status);
      const { error } = await admin.from("subscriptions").upsert({
        user_id: userId,
        plan: live && event.type !== "customer.subscription.deleted" ? "plus" : "free",
        status: event.type === "customer.subscription.deleted" ? "canceled" : s.status,
        current_period_end: end ? new Date(end * 1000).toISOString() : null,
        trial_end: s.trial_end ? new Date(s.trial_end * 1000).toISOString() : null,
        used_trial: true,
        provider_customer_id: typeof s.customer === "string" ? s.customer : s.customer.id,
        stripe_subscription_id: s.id,
        updated_at: new Date().toISOString(),
      });
      if (error) return new Response("db error", { status: 500 }); // Stripe retries
    }
  }
  return new Response(JSON.stringify({ received: true }), { headers: { "content-type": "application/json" } });
});
