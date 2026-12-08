STUDY DESK

This folder is a complete website. No server, no build step, nothing to
install. Keep every file together.

There are two parts to setting it up. Part A puts it on the web. Part B
turns on accounts so you can sign in from any computer and friends can
make their own accounts. Do A first; the site works without B, it just
keeps everything in one browser.


PART A — PUT IT ON THE WEB (two minutes, free)

1. Go to  app.netlify.com/drop
2. Drag this whole folder onto the page. The folder, not the files inside.
3. It gives you a link in a few seconds. That link is the app.

Make a free Netlify account afterwards and you can rename the link to
something you would actually say out loud. Cloudflare Pages, Vercel and
GitHub Pages work the same way.

Every time you change something in this folder (like config.js below),
drag the folder onto Netlify again. If you made an account, drop it onto
your site's Deploys page so the link stays the same.


PART B — TURN ON ACCOUNTS (five minutes, free, no card)

1. Go to  supabase.com  and sign up. Click New project. Give it any name
   and any database password (you will not need the password again).
   Wait a minute while it sets up.

2. In the left menu click SQL Editor, then New query. Open the file
   supabase.sql from this folder, copy everything in it, paste it into
   the query box, and click Run. It should say "Success".

3. In the left menu click Project Settings (the gear), then API.
   Copy two things: Project URL, and the key under "anon public".

4. Open config.js from this folder in any text editor (TextEdit is fine,
   but use Format > Make Plain Text first). Paste the two values between
   the quotes, so it looks like:

   window.STUDY_CONFIG = {
     supabaseUrl: "https://abcdefgh.supabase.co",
     supabaseAnonKey: "eyJhbGciOi..."
   };

   The anon key is meant to be public. It is safe inside a website.

5. Optional but recommended: in Supabase go to Authentication, then
   Providers, then Email, and turn OFF "Confirm email". Then people can
   sign in the moment they create an account instead of waiting for an
   email. Leave it on if you would rather people confirm.

6. Drag the folder onto Netlify again (Part A). Open the link. You will
   see a sign-in screen. Create your account.

If you already used the site without an account on this computer, the
first time you sign in it moves everything from the browser into your
account.


PART C — SELLING STUDY DESK (a parent sets this up, about 45 minutes)

This turns on the business: anyone can sign up, everything in Study Desk
is free for 7 days with a card on file, then $7.99 a month. No free plan.
The AI runs on your server with your key, so students never need their
own. Lessons and practice tests use Claude Sonnet; everything else uses
Claude Haiku, the cheapest model. Rough costs per paying student per
month: AI about $1.50, Stripe about $0.53, so about $6 profit each.

Stripe and Anthropic both require the account owner to be 18 or older,
so a parent opens these accounts in their own name. Payouts go to their
bank account. Subscription income is taxable; keep the Stripe reports.

Everything below is done in a web browser. No Terminal.

C1. Anthropic (the AI)
  1. console.anthropic.com, sign up, create an organization.
  2. Settings > Billing: add $20 of credit. Turn on auto-reload only if
     you want it; otherwise top up by hand.
  3. Settings > Limits: set a monthly spend limit, for example $50. This
     caps the worst case no matter what happens.
  4. Settings > API Keys > Create Key, name it "Study Desk server". Copy
     it somewhere safe for step C3. It is shown once.

C2. Stripe (the payments)
  1. stripe.com, sign up, and finish account setup (identity and bank
     account) so you can receive money. Start in Test mode (switch at the
     top) so you can try everything with fake cards first.
  2. Product catalog > Add product. Name: Study Desk. Price: $7.99,
     Recurring, Monthly. Save, then copy the Price ID (starts price_).
  3. Developers > API keys: copy the Secret key (starts sk_test_).
  4. Settings > Billing > Customer portal: turn it on, allow customers to
     cancel and update payment methods. Save.

C3. Supabase (the server)
  1. SQL Editor > New query: paste all of supabase.sql again and Run. It
     is safe to run again; it adds the tables for plans and limits.
     Then a new query with all of supabase-paid-only.sql, and Run. That
     stops accounts without a trial or subscription from storing files
     on your server.
  2. Edge Functions > Deploy a new function > Via Editor.
     Name it  claude  . Delete the sample code, open
     supabase/functions/claude/index.ts from this folder in TextEdit,
     copy all of it, paste, and Deploy.
  3. Do the same for  billing  (supabase/functions/billing/index.ts)
     and  stripe-webhook  (supabase/functions/stripe-webhook/index.ts).
  4. For EACH of the three functions: open it, go to its settings, and
     turn OFF "Enforce JWT verification". Save. (Each function checks
     sign-in itself; Stripe cannot sign in, so the webhook checks Stripe's
     signature instead.)
  5. Edge Functions > Secrets. Add:
       ANTHROPIC_API_KEY   the key from C1
       STRIPE_SECRET_KEY   the key from C2
       STRIPE_PRICE_ID     the price_ ID from C2
       SITE_URL            your site's address, like https://studydeskapp.com
     Optional daily limits per person (defaults shown):
       TRIAL_CALLS 30, TRIAL_PREMIUM 3, PLUS_CALLS 150, PLUS_PREMIUM 10
     ("premium" means lessons and practice tests, the pricier model.)

C4. Connect Stripe to Supabase
  1. Stripe > Developers > Webhooks > Add endpoint.
     URL: https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook
     (YOUR-PROJECT is the part of your Supabase Project URL before
     .supabase.co.)
     Events: customer.subscription.created, customer.subscription.updated,
     customer.subscription.deleted. Add endpoint.
  2. On the endpoint page, reveal the Signing secret (starts whsec_) and
     add it in Supabase Secrets as  STRIPE_WEBHOOK_SECRET  .

C5. Turn it on
  1. In config.js change  serverAI: false  to  serverAI: true  . Keep
     your supabaseUrl and supabaseAnonKey. Save.
  2. Upload the folder to Netlify again (Deploys tab, drag the folder).
  3. Open the site in a private window. You should see the front page
     with one plan. Create an account; you land on "Start your 7-day
     free trial". Press it, tick the box, and pay with Stripe's test
     card: 4242 4242 4242 4242, any future date, any CVC, any ZIP.
     You land back on the site with "Your free trial has started" and
     the whole app opens. Ask Quiz me for a question; it should work
     with no key anywhere.
  4. Settings > Manage subscription should open Stripe's page where you
     can cancel. Try it.

C6. Go live
  1. In Stripe, switch Test mode off. Create the same product and price
     again in Live mode (Live and Test are separate), and copy the live
     Price ID and the live Secret key (sk_live_).
  2. Add a webhook endpoint again in Live mode (same URL, same three
     events) and copy its new Signing secret.
  3. In Supabase Secrets, replace STRIPE_SECRET_KEY, STRIPE_PRICE_ID and
     STRIPE_WEBHOOK_SECRET with the live ones.
  4. Fill in the highlighted parts of terms.html and privacy.html (your
     name, email, state, date) and upload the folder once more.

Keeping costs safe:
  - Nobody gets in without a card, and accounts without a live trial or
    subscription can't call the AI or store files.
  - Trials have a small daily allowance, so a trial costs a few cents.
  - The monthly spend limit at Anthropic is a hard ceiling.
  - Check console.anthropic.com > Usage once a week at first.


YOUR OWN WEB ADDRESS (instead of netlify.app)

A name like studydeskapp.com costs about $10 to $15 a year. That is the
only fixed cost.

  1. In Netlify: your site > Domain management > Add a domain > type the
     name you want. If it is free to buy, Netlify sells it to you there
     and sets everything up by itself (no settings to copy). Pick
     "Register" and pay.
     (Or buy it at Cloudflare or Namecheap and follow Netlify's
     instructions to point it at your site.)
  2. Wait for Netlify to show the domain as active with HTTPS. Usually
     minutes, sometimes a few hours.
  3. Supabase > Authentication > URL Configuration: set Site URL to the
     new address. Add the old netlify.app address under Redirect URLs.
  4. Supabase > Edge Functions > Secrets: set SITE_URL to the new
     address.
Check the name isn't someone else's trademark before you buy it.


THE API KEY (only if you have NOT done Part C)

With Part C turned on, nobody needs a key: the subscription includes the AI. The rest
of this section is for running Study Desk just for yourself.

Most of the app needs nothing. Reading your files, the Learn screens,
flashcards, matching, the nightly plan, assignments and grades all run
in your browser with no key.

These use Claude and need an Anthropic API key:
  - Teach me (mapping units, lessons, animations)
  - Concept map (one call per unit) and the two-question probe
  - Hard questions (one call to write, one per answer to grade)
  - Worksheets
  - Tonight's packet
  - Practice test (the matching part is free; it comes from your sets)
  - Homework help
  - Quiz me
  - Study guide
  - Ask
  - Build sets from material
  - Reading a Blackbaud screenshot
  - Reading a PDF that is only pictures

Get a key at console.anthropic.com under API Keys, then paste it into
Settings in the app. With an account it is saved to your account so you
only do it once. Without an account it stays in that browser.

Costs are small. A lesson is a few cents. A quiz question is less than a
cent. Ten dollars of credit lasts a long time for one student. Friends
who use the site put in their own keys; yours is never shown to them.


WHAT TO DO EACH DAY

At school or right after:
  Scan today's work. Take photos of your notes, worksheets, handouts or
  the board, one class at a time. It reads them, writes today's class
  note for you, adds any homework it sees to Assignments, and saves
  anything your teacher marked wrong into Mistakes.

At night:
  1. Open the link. Tonight shows one list across all your classes, most
     important first, cut to the time you have (pick 30 min to 2 hours at
     the top). Anything that does not fit waits under If you have more
     time.
  2. Drop a screenshot of your Blackbaud assignment center in Today's
     check-in once a day.
  3. Do the list top to bottom. Tonight's packet for a class reteaches
     what happened in class, then gives you eight questions, a challenge
     question, and "Eight harder questions" if you want extra work. Any
     question has a Harder version button that climbs to the hardest.
  4. If you do not feel like starting, press Just do 10 minutes. It picks
     the most useful ten minutes and starts a timer.

Schedule:
  Put every test date in (Edit class, or it comes from Blackbaud). The
  Schedule plans each test backwards over the week before: relearn,
  practice test, fix mistakes, hardest questions, second practice test,
  light review the night before. "Add to my calendar" downloads a file
  that puts your study time and test dates in Apple Calendar with
  reminders two days and one day before each test. Download it again
  when things change. Set your usual study time on the Schedule page.

The night before a test anyway:
  Tonight shows "Test tomorrow: the best 90 minutes". It is the order
  that gets the most points per minute: open mistakes, one timed
  practice test, the review sheet, your weakest unit, then sleep.

Studying for a test:
  History and review shows everything you did in a class day by day:
  notes, scans, packets, practice tests, lessons. Pick where the test
  starts and press "Make a review sheet from all of this" for a printable
  review with a must-know list, your own traps, and mixed practice.

Mastering a unit (new in version 16):
  Concept map breaks each unit into the ideas you have to master, in the
  order they build on each other, with how each one works, every term you
  must be fluent in, and the mistakes people make. Each concept is marked
  Unseen, Fragile, Developing or Mastered. Before a concept is taught you
  answer two short probe questions so the teaching starts at your gaps.
  "Be fluent in" turns the terms into flashcards in one click.

  Hard questions never ask you to recall a definition. They make you
  explain why something happens, find and fix the error in someone's
  work, connect two ideas, or build something backwards. Your answer is
  scored 0 to 4 on accuracy, logical completeness and edge cases. If it is
  below the bar you get one pointed counter-question and have to revise
  before the full answer unlocks (or after three tries). A concept counts
  as Mastered only after you prove it twice and keep it; when its review
  date comes up it appears on Tonight as "Hard questions".

  Worksheet makes a guided practice page on any topic: big idea, a boxed
  core concept, worked examples you can hide and try first, then four
  tiers: fluency, setup, spot the error, and an AP-style free response.
  Math is typeset and figures are drawn for you. Every numeric answer in
  the key is recomputed by the app; if the AI got one wrong it is fixed
  and marked "corrected", so you never practise against a wrong key.

  Hard questions, the concept map and worksheets open in focus mode: the
  menus disappear and the page becomes one reading column. "Leave focus"
  (top right) brings them back. On a wide screen the menu is a column on
  the left; "Hide" tucks it away.

Learning activities:
  Teach me has a lesson, slides, an animation, check questions, and
  Explain it back, where you explain the unit in your own words and it
  tells you what you got, what you missed, and what to answer next.
  Progress and memory shows what the app has learned about you; every
  question it writes is aimed at those weak spots.

Things you can print: tonight's list and packets, the two-week schedule,
practice tests, review sheets, lesson handouts, flashcard sheets,
matching worksheets, mistake sheets and the study guide. Each has an
answer key on its own page.

Each class has: Concept map, Hard questions, Worksheet, Teach me (map the material into units, then a lesson with
slides, an animation and check questions per unit), Tonight's packet,
Learn, Flashcards, Matching, Quiz me, Practice test, Mistakes, Ask and
homework help (hints first, then check my answer, then the solution),
Study guide, Class notes, Sets, Material, Progress.


SECURITY

- Each account's classes, material and progress are locked to that
  account on the server (row level security in supabase.sql). Another
  signed-in person cannot read them even if they try.
- Passwords must be at least 8 characters. Settings has Change password
  and Sign out on every device.
- _headers adds browser security rules on Netlify: the site cannot be
  embedded in another site, and it can only talk to Supabase and
  Anthropic.
- Your Anthropic key is stored on your own account row, readable only by
  you. If you use Part C, friends never see it; it lives in Supabase
  secrets.


IF SOMETHING BREAKS

The app catches its own errors and prints what went wrong on screen with
a way back. Copy that text and send it.

"The sign-in library did not load": your connection blocked
cdn.jsdelivr.net. Try again on another network.

Blackbaud screenshot added nothing: make sure the screenshot shows the
assignment names and due dates, not just the calendar squares. Two
screenshots are fine, drop them together.

Files that are "pictures with no text": that is what exported slides and
scanned handouts are. There is a button to read them by looking, which
uses your key.
