// Study Desk — the AI on your server.
// Only signed-in people on Plus (or in their free trial) can use it. Your
// Anthropic key never reaches the browser. Lessons and practice tests are
// written by Sonnet; everything else uses Haiku, the cheapest model.
//
// Deploy in the Supabase dashboard: Edge Functions > Deploy a new function >
// Via Editor, name it "claude", paste this file, Deploy. Then turn OFF
// "Enforce JWT verification" for it (this function checks sign-in itself).
//
// Secrets (Edge Functions > Secrets):
//   ANTHROPIC_API_KEY   required
//   TRIAL_CALLS, TRIAL_PREMIUM, PLUS_CALLS, PLUS_PREMIUM   optional daily limits
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });
const num = (k: string, d: number) => {
  const v = Number(Deno.env.get(k));
  return Number.isFinite(v) && v > 0 ? v : d;
};

// Which model does which job. "premium" jobs use the stronger, pricier model
// and have their own smaller daily allowance.
type Task = { model: string; effort: "low" | "medium"; premium: boolean; maxTokens: number };
const TASKS: Record<string, Task> = {
  lesson: { model: "claude-sonnet-5-5", effort: "medium", premium: true, maxTokens: 16000 },
  test: { model: "claude-sonnet-5-5", effort: "medium", premium: true, maxTokens: 14000 },
  general: { model: "claude-haiku-5-5", effort: "medium", premium: false, maxTokens: 12000 },
  light: { model: "claude-haiku-5-5", effort: "low", premium: false, maxTokens: 8000 },
};
// Calls per person per day. A trial costs you a few cents at most.
const LIMITS = {
  trialing: { calls: num("TRIAL_CALLS", 30), premium: num("TRIAL_PREMIUM", 3) },
  active: { calls: num("PLUS_CALLS", 150), premium: num("PLUS_PREMIUM", 10) },
};
const MAX_BODY = 12_000_000; // about eight photos

const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: { message: "POST only" } }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json({ error: { message: "Sign in first." } }, 401);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: { message: "too large" } }, 413);
  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: { message: "bad request" } }, 400); }

  // Plan: only the server (the Stripe webhook) writes subscriptions, so this can be trusted.
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: sub } = await admin.from("subscriptions")
    .select("plan,status,current_period_end,trial_end,used_trial").eq("user_id", user.id).maybeSingle();
  const live = !!sub && sub.plan !== "free" && (sub.status === "active" || sub.status === "trialing") &&
    (!sub.current_period_end || new Date(sub.current_period_end) > new Date());
  const status: "active" | "trialing" | "free" = live ? (sub!.status as "active" | "trialing") : "free";
  const lim = status === "free" ? { calls: 0, premium: 0 } : LIMITS[status];

  const day = new Date().toISOString().slice(0, 10);
  const { data: row } = await admin.from("usage").select("calls,premium_calls")
    .eq("user_id", user.id).eq("day", day).maybeSingle();
  const used = row?.calls ?? 0, premiumUsed = row?.premium_calls ?? 0;

  if (body?.usage === true) {
    return json({
      plan: live ? sub!.plan : "free", status, trial_end: sub?.trial_end ?? null,
      can_trial: !sub?.used_trial, used, limit: lim.calls, premium_used: premiumUsed, premium_limit: lim.premium,
    });
  }
  if (!live) return json({ error: { message: "plus required" } }, 402);
  if (!Array.isArray(body?.messages) || !body.messages.length) return json({ error: { message: "bad request" } }, 400);
  if (used >= lim.calls) return json({ error: { message: "daily limit reached" } }, 429);

  let task = TASKS[body.task] ?? (body.output_config?.effort === "low" ? TASKS.light : TASKS.general);
  // Out of premium for today: still answer, on the cheaper model.
  if (task.premium && premiumUsed >= lim.premium) task = TASKS.general;
  await admin.from("usage").upsert({
    user_id: user.id, day, calls: used + 1, premium_calls: premiumUsed + (task.premium ? 1 : 0),
  });

  const params: Record<string, unknown> = {
    model: task.model,
    max_tokens: Math.min(Number(body.max_tokens) || 4000, task.maxTokens),
    messages: body.messages,
    output_config: { effort: task.effort },
  };
  if (typeof body.system === "string") params.system = body.system;

  try {
    // Sonnet can hand a declined request to a fallback model; Haiku has no fallback.
    const msg = task.model === "claude-sonnet-5-5"
      ? await anthropic.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } as any)
      : await anthropic.messages.create(params as any);
    return json(msg);
  } catch (err) {
    if (err instanceof Anthropic.APIError) return json({ error: { message: err.message } }, err.status ?? 500);
    return json({ error: { message: "The AI is not reachable right now." } }, 502);
  }
});
