# VBEATS — premium beat marketplace

A full-stack marketplace where producers upload, showcase and sell beats, and artists preview, license and download them.
Built with **Next.js 16 (App Router, Cache Components)**, **Supabase** (Auth, Postgres, Storage) and **Stripe** (Checkout + Connect).

> The site name defaults to VBEATS — set `NEXT_PUBLIC_SITE_NAME` to rename the whole site.

![Homepage](docs/screenshots/home.jpg)

| Explore with BPM / key / genre filters | Beat page & player |
|---|---|
| ![Explore](docs/screenshots/explore-filters.jpg) | ![Beat page](docs/screenshots/beat-page-player.jpg) |
| **Producer studio** | **Admin dashboard** |
| ![Studio](docs/screenshots/studio-overview.jpg) | ![Admin](docs/screenshots/admin-analytics.jpg) |

---

## Features

**Marketplace**
- Homepage: hero search, featured beat, trending, staff picks, new releases, best-selling chart, popular genres, featured producers, recently uploaded.
- Explore with a **Beats | Beat packs** switch at the top. Beat packs can be searched (also by the beats inside a pack), filtered by genre and sorted (newest, best selling, price).
- Explore beats with filters that all combine instantly and live in the URL (shareable):
  dual-handle **BPM slider (40–220)**, **circle-of-fifths key wheel** (12 relative major/minor pairs, multi-select), genre, mood, price range (EUR/PLN/USD), free beats, exclusive available, staff picks, and sort (newest, trending, most popular, best selling, price).
- Full-text + prefix search across titles, tags, moods and producer names.
- Persistent audio player (waveform seek, volume, queue, keyboard & lock-screen controls). Waveforms are computed from the real audio at upload time.
- Beat pages with license comparison, reviews from verified buyers, related beats, SEO metadata and JSON-LD.
- Producer directory and public producer profiles.

**Following**
- Anyone signed in can follow anyone: producers and other members (Follow button on every profile; members who don't sell beats get a simple profile page with Follow and Message). Profiles show followers and following counts; each opens the list of people.
- Account → **Following** lists the people you follow (unfollow or follow back right there) and the newest beats of the producers among them. The homepage shows “From producers you follow” at the top.
- Blocking someone also removes the follows between you, and neither of you can follow the other while the block lasts.

**Buying**
- Five configurable license tiers (Basic MP3, Premium WAV, Trackout/Stems, Unlimited, Exclusive) plus optional free downloads.
- Cart (one license per beat), EUR, PLN and USD pricing, Stripe Checkout (cards, BLIK, Przelewy24 when enabled).
- **Website fee**: buyers pay a fee on top of every purchase (10% by default, Admin → Settings). It's mentioned under the license prices and shown as its own line in the cart, at Stripe Checkout, in the confirmation email and in the order history. Producers keep their whole price.
- Instant, permanent library: expiring signed download links and an auto-generated **PDF license agreement** per purchase. License links carry a pass that works for a day, so the PDF opens in any window, including a new window of the site added to a phone's or tablet's Home Screen (which isn't signed in). A link that doesn't belong to the account brings you back to the library with an explanation.
- Order confirmation emails, purchase history, favorites.

**Selling**
- “Become a seller” onboarding, producer studio with analytics (earnings chart, plays, top beats, recent sales).
- Studio → **Upload**: choose between one beat and a beat pack. **My beats** lists both (Beats | Beat packs).
- Upload form: resumable uploads (cover, tagged preview, MP3, WAV, stems ZIP), tap-tempo, key picker, moods, tags, per-tier prices in EUR, PLN & USD with suggested conversion, editable usage terms, reusable license defaults.
- **Drafts**: “Save draft” works at any point, even before the title, genre or BPM (an untitled draft is called “Untitled beat”). Studio → My beats has a **Drafts** button that lists them with what each still needs; submitting or publishing still requires everything.
- Producers keep 100% of their prices (buyers pay the website fee). Stripe Connect Express payouts: automatic transfer of the seller’s earnings after each sale.

**Beat packs**
- Producers bundle 2–50 of their own beats into a pack: pick beats they already uploaded and/or upload new ones right in the pack editor. One cover for the pack, optionally used for every beat in it.
- In the pack editor each beat's own prices and free download (tagged preview) can be set, like for a single beat; the pack's prices are compared with buying the beats one by one.
- One price per license for the whole pack (EUR, PLN, USD). Buyers get that license for every beat in the pack, with the files and a PDF license agreement for each one.
- While a pack is on sale, its beats are only shown and sold inside it: they're not listed on the producer's profile, in Explore, on the homepage or in search (search finds the pack instead), and a beat's own page leads to its pack. On the pack page buyers can get the whole pack or license a single beat at its own price. When the pack goes off sale, its beats are listed on their own again.
- Pack pages (tracklist, “cheaper than buying one by one”), a Beat packs page, packs on the homepage and producer profiles, and a review queue in Admin → Packs.
- A pack is only on sale while it's published and all of its beats are available.

**Collaborations**
- A producer invites another producer to one of their beats (beat editor → Collaboration, or while uploading). The invite pops up at the top of the other producer's studio (plus a badge on their account menu and an email), where they accept or decline.
- The inviting producer chooses the split: the collaborator's share of every sale, 1–99 % (50/50 by default; a slider, quick 50/50 · 60/40 · 70/30 · 80/20 buttons, or type the number). The invite shows the share before it's accepted.
- Once accepted, every sale of the beat is split that way: each producer gets their share of the price (all of it goes to producers unless Admin → Settings also takes a fee from them), paid out to their own payout account. In a beat pack, each beat is an equal part of the pack and a co-produced beat's part is split. Sales, Overview and My beats in the studio show each producer their own share.
- The beat credits both producers (beat page, cards, lists) and is listed on both profiles. The owner can cancel an open invite; only the collaborator (or an admin) can end an accepted collaboration.

**Messages**
- Direct messages between any two members: inbox with unread counts, live delivery (Supabase Realtime, with automatic fallback to checking every 20 seconds), “Seen”, links, a notification while browsing elsewhere, and an unread badge in the navbar.
- “Message” buttons on producer profiles and beat pages; block / unblock (also under Account → Settings); “Delete conversation” hides it for you only.
- **Reactions**, like Messenger: hover a message (long-press on phones) for ❤️ 😂 😮 😢 😡 👍, or **+** for any emoji (searchable). One reaction per person per message; picking it again takes it back. The other person sees it live.
- **Photos and videos**: up to 10 per message, 50 MB each (JPG, PNG, WebP, GIF, MP4, MOV, WebM): pick them, paste them or drop them on the conversation. They're kept privately: only the two people in the conversation can open them. Photos open full screen; videos play in the chat.
- **Pin conversations** to the top of the inbox (conversation menu, or the pin button in the inbox).
- **Message status** under your latest message, updated live: *Sending…* → ✓ *Sent* (the server has it) → ✓✓ *Delivered* (it reached the other person's browser: they were on the site) → ✓✓ *Seen* (they opened the conversation).

**Plug-ins**
- A page for DLAY, the site's own free delay plug-in (`/plugins/dlay`): screenshots, what is inside and how to install it. It is linked from the home page, the footer and (on wide screens) the top bar.
- The installers are for members. A visitor is asked to sign in or sign up and comes straight back to the page; a member gets the newest file for Windows or Mac with one click.
- A plug-in can cost money (VoiceSynth, `/plugins/voicesynth`, and Loam, `/plugins/loam`): its page and its card show the price, with the price before a discount crossed out. A member pays once by card (Stripe Checkout), comes back to the page and downloads it there from then on; the purchase is in their order history, a confirmation goes out by email, and Admin → Orders → Plug-in sales lists every purchase with a refund button.
- **My profile → Plug-ins** (`/account/plugins`): every plug-in a member bought or downloaded, with its licence (who it is licensed to, the purchase, what it allows, and a licence PDF), the version they downloaded last for Windows and Mac next to the newest one, and an **Update** button when a newer version is out.
- **Admin → Plug-ins** (`/admin/plugins`): each paid plug-in's regular price in EUR, PLN and USD, an optional sale (sale prices, or "take off 50%" to fill them in, and an optional last day after which it ends by itself) and the label on its card. Saving shows in the shop at once.

**Appearance**
- Dark or light theme and seven accent colours (Account → Settings; black & white by default), remembered per device and applied before the page paints.

**Administration** (`/admin`, only for admin accounts)
- Analytics: revenue (EUR/PLN/USD), sales, users, platform earnings, monthly revenue chart, most popular & best-selling beats, recent purchases.
- Beat moderation queue (approve / reject with reason / feature / lock / edit / delete), beat pack review queue, user roles & verified badges, orders with one-click refunds, seller payouts, platform settings (website fee % paid by buyers, optional fee from producers, approval workflow, seller signups, EUR→PLN rate), genre management.

---

## Security model

Authorization is enforced **in the database**, never only in the UI:

| Layer | What it does |
|---|---|
| Row Level Security on every table | Public can read only *published* beats; sellers read/write only their own beats & licenses; buyers read only their own orders/purchases; admins read everything. |
| Guard triggers | Users can’t change their own role/verified/featured flags; sellers can’t approve, feature, or alter sales stats; uploaded file paths must be in the producer’s own storage folder; the last admin can’t be demoted. |
| Deferred validation | A beat can only be pending/published when it has a preview and the files every enabled license delivers. |
| Service-role-only functions | `create_pending_order`, `fulfill_order`, `apply_order_refund` cannot be called from the browser. Prices and the website fee are always computed in the database; an item that can't be delivered is refunded with its fee. |
| Storage | Purchased files live in a **private** bucket; buyers receive 60-second signed URLs after an ownership check. License PDF links carry an HMAC-signed pass (24 hours) made only on the buyer's own library and order pages. |
| Stripe | Webhooks are signature-verified; fulfilment is idempotent (safe on retries and on the success-page fallback). Exclusive-license races are detected and the second buyer is refunded automatically. |
| Comments under beats | Everyone can read the comments of a beat they can see; only someone signed in can post, always as themselves (the database fills in who wrote it and when), and only on a published beat. The database tidies the text (up to 1000 characters, shown as plain text, never as HTML), limits each person to 5 comments a minute and 30 an hour, refuses the same text twice on one beat in a day, and refuses comments from someone the producer blocked (or replies to someone who blocked them). The writer, the beat's producer and admins can delete a comment, which deletes its replies and their notifications (database update 27). |
| Signing in with a username | The sign-in page takes an email or a username. With an email the browser signs in with Supabase directly. With a username the server (`src/actions/sign-in.ts`) looks up the account's email with the service role, never sends it to the browser, signs in, and hands the browser the session; an unknown username and a wrong password get the same answer. Because those sign-ins reach Supabase from the server, it counts wrong passwords itself in `sign_in_attempts` (database update 26: a hash of the visitor's IP address and the account, readable only by the server): 10 in 15 minutes from one connection or for one account and username sign-in waits; signing in with the email still works. |
| Two-factor authentication | Optional TOTP for everyone (Account → Settings), **required for administrators**: admin powers only exist in sessions that passed two-factor sign-in (`is_admin()` checks the session's `aal2` level). For anyone who set it up, a password-only session gets nothing from the database or storage until the code is entered. |
| Beat packs | A pack can only contain the producer's own beats, and its price is computed in the database at checkout. A pack with an unavailable beat can't be bought; refunding a pack revokes the license of every beat in it. |
| Collaborations | Invites, answers and endings only go through database functions that check who's asking (the beat's owner invites producers only; only the invited producer can accept; the owner can't end an accepted collaboration). The split (1–99 %, fixed when the invite is sent) is made by the database when the sale is recorded. |
| Messages | Only the two people in a conversation can read it (administrators can't either). Messages are written only through `send_message()`: 1–2,000 characters, at most 20 a minute and 500 a day per person, and 30 new conversations a day. A block stops messages in both directions and isn't visible to the blocked person. Photos and videos are in a private bucket: only the two people in the conversation can upload (into their own folder) and open them, and `send_message()` checks every file. Reactions go through `react_to_message()` (members only, 60 a minute). “Delivered” and “Seen” times are only visible to the two people in the conversation, and nobody can mark messages delivered for someone else; each person's deleted and pinned state stays private. |
| Following | You can only follow (and unfollow) as yourself. Anyone can be followed, except across a block (blocking removes the follows between two people). Who follows whom is public, like on other social sites. |
| Plug-in downloads | The installers are in a private bucket with no storage policy at all, so nothing reaches them through the API. `/api/plugins/<plugin>/download` checks the session on the server (a password-only session of someone with two-factor set up is sent to enter the code first) and only then hands out a 60-second signed link. |
| Plug-in purchases | For a plug-in with a price, that address also checks that the member bought it (a paid row in `plugin_purchases`). Those rows are written only by the server: the price is read on the server from `plugin_prices` (or the catalog in the code before database update 23), never taken from the browser; only the server changes `plugin_prices`, after checking that an admin signed in with two-factor, and everyone can only read it; the purchase becomes paid when Stripe confirms the payment (webhook, or the buyer coming back from the payment page: whichever is first, the other finds it done). Members can read their own purchases and change none; a member can own a plug-in once, and a second payment for the same one is refunded automatically. A full refund takes the download away again. |
| HTTP headers | Content-Security-Policy (scripts only from the site, no plugins/framing/foreign form targets, network and media limited to the site and Supabase), HSTS, `X-Frame-Options`, `Cross-Origin-Opener-Policy`, a restrictive `Permissions-Policy`, `nosniff`. |
| Cookies | Only necessary cookies by default; preferences (currency, volume, view) are stored after consent from the cookie banner. No advertising or tracking cookies. Policy at `/legal/cookies`. |

`supabase/tests/security_tests.sql` contains 255 assertions covering these rules (role escalation, cross-seller edits, file-path hijacking, self-approval, browser access to order functions, exclusive races, refunds, two-factor enforcement, message privacy, blocking and rate limits, beat packs, collaborations and split payouts, following and blocking, reactions, private photos and videos, pins, delivery receipts, the private plug-in bucket, plug-in purchases, the website fee, drafts…).

---

## Local development

Prerequisites: **Node ≥ 20.9**, **Docker**, and the Supabase CLI (installed as a dev dependency, use `npx supabase`).

```bash
npm install
```

```bash
npx supabase start
```

Copy the printed keys into `.env.local` (see `.env.example`):

```bash
cp .env.example .env.local
```

- `NEXT_PUBLIC_SUPABASE_URL` → `http://127.0.0.1:54321`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` → the `Publishable` key
- `SUPABASE_SECRET_KEY` → the `Secret` key

```bash
npm run dev
```

Signup email confirmation is switched off in the local config (`supabase/config.toml`) for convenience — keep it **on** in production (Supabase dashboard → Authentication → Email). Other local emails (password reset) are captured by Mailpit at http://127.0.0.1:54324.

Run the database security suite (resets the **local** DB):

```bash
SUPABASE_SECRET_KEY=<local secret key> npm run test:db
```

---

## Production setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Link and push the schema (migrations in `supabase/migrations`):
   ```bash
   npx supabase link --project-ref YOUR-PROJECT-REF
   ```
   ```bash
   npx supabase db push
   ```
   This creates all tables, policies, functions, storage buckets and storage policies.
   *Without the CLI:* open **SQL Editor** and run each file in `supabase/migrations` in order (1 → 27). Every file can safely be run again.
   File 8 (`…_messages.sql`) also turns on Realtime for the `messages` table, which live messages need (Database → Publications → `supabase_realtime` should list `messages` and `conversation_members`). File 13 (`…_social_and_chat.sql`) adds `message_reactions` to it and creates the private `message-media` bucket for photos and videos in messages; file 14 (`…_follow_anyone_and_receipts.sql`) adds `conversation_receipts` (live “Delivered” and “Seen”). File 15 (`…_plugin_downloads.sql`) creates the private `plugin-files` bucket for the plug-in installers (see *Plug-in downloads* below). File 16 (`…_buyer_fee_and_drafts.sql`) switches to the buyer-paid website fee (10%; producers keep 100%) and allows drafts without a genre or BPM. File 17 (`…_beat_likes.sql`) lets producers see who liked their beats. File 18 (`…_typing_indicator.sql`) adds the Realtime rules for “typing…” in messages: only a conversation's two members can use its private channel. File 19 (`…_plugin_download_log.sql`) records who downloaded each plug-in (Admin → Orders → Plug-in downloads). File 20 (`…_groups_beats_in_chat_notifications.sql`) adds group chats (name, picture, adding and removing people), pinned messages, sending beats in messages, and notifications (likes, sales, free downloads, follows, collaboration invites and beat reviews); it adds `notifications` to the Realtime publication for the live bell. File 21 (`…_quick_search.sql`) adds Quick Search: the private `beat_skips` table and `quick_search_deck()`, which picks the next beats from what someone liked and skipped. File 22 (`…_plugin_purchases.sql`) adds `plugin_purchases` for plug-ins that cost money (see *Plug-in downloads* below); until it is run, a paid plug-in's page shows its price but the Buy button says that plug-in sales aren't set up yet. File 23 (`…_plugin_prices.sql`) adds `plugin_prices`, where Admin → Plug-ins keeps the plug-in prices and sales; until it is run, the shop uses the prices written in `src/lib/plugin-catalog.ts` and Admin → Plug-ins says the update is missing. File 24 (`…_first_beat.sql`) adds `first_beat_seconds` to beats: how far into the preview the first beat is (0 unless the file starts with silence, a count-in or a tag), so Quick Search can start 16 bars after it. Uploading a preview measures any silence at the start of the file; until the update is run, Quick Search counts from the start of the file. File 25 (`…_first_beat_bar.sql`) adds `first_beat_bar`: producers say where the beat comes in as a bar under the preview in the beat's form (**First beat at** bar 1, 2, …, counted from where the sound starts, with **Listen from here** to check it), and the form saves `first_beat_seconds` from it: the silence plus the bars before it at the beat's tempo. File 26 (`…_sign_in_attempts.sql`) adds `sign_in_attempts`, the server's count of wrong passwords when people sign in with a username; until it is run, signing in with a username works without that limit. File 27 (`…_beat_comments.sql`) adds comments under beats: `beat_comments` (anyone signed in can comment on a published beat and reply; the writer, the beat's producer and admins can delete) and two notifications, “commented on your beat” and “replied to your comment”; until it is run, the comments section stays empty and posting a comment fails.
3. **Authentication → URL Configuration**: set *Site URL* to your domain (e.g. `https://yourdomain.com`) and add `https://yourdomain.com/**` to *Redirect URLs*.
4. **Authentication → Email**: keep “Confirm email” on. Configure a custom SMTP sender for production volumes. Under **Multi-Factor**, keep **TOTP (App Authenticator)** enabled.
   *Optional (recommended):* to let users confirm on a different device than they signed up on, change the email templates’ link to
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next=/account`
   (use `type=recovery&next=/reset-password` for the reset-password template). The default PKCE flow via `/auth/callback` works without changes.
5. **Storage**: the free plan caps uploads at 50 MB per file. WAVs and stem packs are often larger — on the Pro plan raise the global upload limit (Storage → Settings) to e.g. 500 MB. Bucket limits are already set by the migration.

### 2. Make yourself the administrator

Register on the site with your email, then run this once in the Supabase **SQL Editor** (only people with database access can create admins):

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

Then sign in, open **Account → Settings** and set up **two-factor authentication** (any authenticator app). The admin dashboard requires it.

The admin dashboard is at `/admin`. Non-admins get a 404 there, and every admin action is re-checked by the database.

Lost your authenticator? Remove the old one in the SQL Editor, then set it up again:

```sql
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'you@example.com');
```

### 3. Stripe

1. **API keys** → put the secret key in `STRIPE_SECRET_KEY`.
2. **Payment methods** (Settings → Payment methods): enable Cards, and for Poland **BLIK** and **Przelewy24**. Checkout shows the methods available for the buyer’s currency (EUR, PLN or USD — BLIK and Przelewy24 only appear for PLN/EUR).
   *Currencies:* when a buyer pays in a currency your Stripe account doesn't hold, Stripe converts it to your account's currency. Producer transfers then use the converted amount automatically. To keep USD or EUR sales unconverted, add a bank account in that currency if Stripe offers it for your country (Settings → Bank accounts and currencies).
3. **Connect**: enable Connect with **Express** accounts so producers can onboard for payouts. The platform keeps the configured fee (default 20 %) and transfers the rest after each sale (*separate charges and transfers*).
4. **Webhooks** → add an endpoint `https://yourdomain.com/api/webhooks/stripe` listening to:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `checkout.session.expired`
   - `charge.refunded`
   - `account.updated` — enable **“Events on Connected accounts”** for this one (if you create a separate Connect endpoint, put its secret in `STRIPE_CONNECT_WEBHOOK_SECRET`).

   Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
5. Local testing with the Stripe CLI:
   ```bash
   stripe listen --forward-to localhost:3000/api/webhooks/stripe
   ```

Even if a webhook is delayed, the checkout success page verifies the session with Stripe and fulfils the order (idempotently). Plug-in purchases use the same endpoint and the same events, and their own return address (`/api/plugins/<plugin>/purchased`) does the same check.

### 4. Email (order confirmations)

Create a [Resend](https://resend.com) API key, verify your sending domain, and set `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `VBEATS <orders@yourdomain.com>`). Without them the app runs normally and logs emails instead of sending them. Emails sent: order confirmation (buyer), new sale (seller), beat approved / rejected (seller).

### 5. Plug-in downloads (DLAY, VOXSHIMMER, VoiceSynth, NEBULA, Loam)

Each plug-in page offers whatever installers it finds in its folder of the private `plugin-files` bucket (created by migration 15): `dlay` for DLAY, `voxshimmer` for VOXSHIMMER (`VOXSHIMMER-<version>-Windows.zip`, `VOXSHIMMER-<version>-macOS.zip`), `voicesynth` for VoiceSynth (`VoiceSynth-<version>-Windows.zip`, `VoiceSynth-<version>-macOS.zip`), `nebula` for NEBULA (`NEBULA-<version>-Windows.zip`, `NEBULA-<version>-macOS.zip`), `loam` for Loam (`Loam-<version>-Windows.zip`; it is made for Windows only). The steps are the same for all of them; for DLAY, to publish a version:

1. Supabase dashboard → **Storage** → `plugin-files` → open the folder `dlay` (create it the first time).
2. Upload the two archives as the plug-in's build names them: `DLAY-<version>-Windows.zip` and `DLAY-<version>-macOS.zip`. The name tells the site which system and version a file is, so don't rename them (a ` (1)` added by the browser is fine). It also tells the site whose installer a file is: one that carries another plug-in's name (`VOXSHIMMER-…` uploaded into `voicesynth`, say) is ignored, and a plug-in that costs money offers only files that carry its own name. A file put in the wrong folder shows as “Coming soon”, never as the wrong plug-in; the server's log names it.

Within a few minutes the page offers the highest version it finds for each system; older files can stay or be deleted. Until a system has a file, its button says “Coming soon”. The free plan's 50 MB cap per file is enough for both archives. The server needs `SUPABASE_SECRET_KEY` to read the bucket, as it does for purchased files.

**Update notices in the plug-ins.** When a producer opens a plug-in in their DAW, it asks `/api/plugins/<plugin>/latest` (at most every 6 hours), which answers with the highest version in the bucket, e.g. `{"plugin":"voxshimmer","name":"VOXSHIMMER","version":"1.1.0","versions":{"windows":"1.1.0","macos":"1.1.0"},"page":"…/plugins/voxshimmer"}`. If that is newer than the plug-in's own version, the plug-in shows a notice with **Later** (asks again in a day) and **Update** (opens `/plugins/<plugin>?update=<version>#download`, where the page shows the download and three steps: download, close the DAW, run the installer). So to release an update: raise the version in the plug-in's `CMakeLists.txt` (`project(VOXSHIMMER VERSION …)`), build, and upload the new archives as above. Only builds that have the update check will show the notice, so producers install the first such build themselves.

`/plugins` lists every plug-in in `src/lib/plugin-catalog.ts` with its picture, name and price. A new plug-in needs an entry there (name, kind, formats, price or `null` for free, a 16:9 picture in `public/plugins/<slug>/`), its own page at `src/app/plugins/<slug>/page.tsx` and its installers in a `<slug>` folder in the bucket. Two optional fields keep the site from promising what a plug-in does not do: `platforms` lists the systems it is made for (Loam: Windows; left out, Windows and Mac), and `offline` says that it never goes online, so its account page and its licence don't mention signing in inside the plug-in or update notices there.

**A plug-in that costs money** (VoiceSynth, Loam). Whether a plug-in is free or sold is set in the catalog (`price`: `null` for free), because the plug-ins are built knowing it. What a sold one costs is set in **Admin → Plug-ins** (database update 23): its regular price in each currency, and while it is on sale the sale price, shown with the regular price crossed out and how much is taken off (optionally until a last day, after which the regular price comes back by itself within a minute or so). The checkout always charges the price saved there at that moment. The catalog's `price` and `listPrice` are only where the prices start (VoiceSynth: $25 instead of $99, €22 instead of €87, 95 zł instead of 375 zł; Loam: $10, €9, 37 zł), used until update 23 is in. Its page uses `<PluginPurchase>` where the free ones use `<PluginDownload>`: a visitor is asked to sign in, a member sees **Buy**, pays on Stripe's page and comes back to the downloads. What it needs:

- database updates 22 (`plugin_purchases`) and 23 (`plugin_prices`);
- Stripe set up as in step 3, with its webhook (the same endpoint and events as for beats);
- the installers in the bucket, as above. Nobody who hasn't bought it can download them: `/api/plugins/<plugin>/download` checks the purchase. Until a file is there, the page says “Coming soon” and nothing can be bought; with one system's file only, it says which system it is for.

The whole price is the site's: there is no website fee on top and no producer share. Purchases are in **Admin → Orders → Plug-in sales**, each with a **Refund** button (the money goes back through Stripe and the plug-in leaves the buyer's account; a refund made in the Stripe dashboard does the same). Administrators signed in with two-factor can download a paid plug-in without buying it, to try the page. To give someone a plug-in, add a row to `plugin_purchases` in the Supabase table editor: their `buyer_id` (their id in `profiles`) and `buyer_email`, `plugin` (e.g. `voicesynth`), a `currency`, `amount` 0 and `status` `paid`.

### 6. Deploy (Vercel recommended)

1. Import the repository in Vercel.
2. Add every variable from `.env.example` (with production values; `NEXT_PUBLIC_SITE_URL` = your domain).
3. Deploy. Cached catalogue pages revalidate automatically after uploads, approvals and sales.

---

## Configuration

| What | Where |
|---|---|
| Site name | `NEXT_PUBLIC_SITE_NAME` |
| Platform fee, approval workflow, seller signups, EUR→PLN suggestion rate, genres | Admin → Settings |
| Default license tiers & terms | `src/lib/constants.ts` (`DEFAULT_LICENSES`) — sellers can also save their own defaults |
| Colours, fonts, effects | `src/app/globals.css` (`@theme` tokens) and `src/app/layout.tsx` |
| Logo and site icons | `public/brand/logo-512.png` (top bar, footer, sign-in pages), `src/app/icon.png`, `src/app/apple-icon.png`, `src/app/favicon.ico` |
| Legal pages | `src/app/legal/*` — **generic starting text; have it reviewed for your jurisdiction before launch** |

## Project structure

```
src/
  app/                 routes (marketplace, account, dashboard = producer studio, admin, api)
  actions/             server actions (beats, packs, collaborations, checkout, plug-in checkout, profile, seller, admin, reviews)
  components/          UI (player, beats, explore filters, studio, admin, layout, ui primitives)
  lib/
    data/catalog.ts    cached public queries ("use cache" + tags)
    orders.ts          fulfilment, refunds, seller transfers, emails
    license-pdf.ts     license agreement PDF generator
    plugin-catalog.ts  the plug-ins listed on /plugins (name, free or sold, picture)
    plugin-prices.ts   plug-in prices and sales (Admin → Plug-ins, database update 23)
    plugins.ts         plug-in installers in the private bucket (newest version per system)
    plugin-purchases.ts  plug-ins that cost money: who owns one, payments confirmed, refunds
    supabase/          browser / server / service-role / public clients + session proxy
  stores/              client state (player, cart, currency, favorites, messages)
  proxy.ts             session refresh + route protection
supabase/
  migrations/          schema, RLS, functions, storage
  tests/               database security test suite
```

## Notes

- Prices are stored per license in EUR, PLN and USD (minor units) — no runtime conversion at checkout. USD prices are suggested from EUR at the rate in Admin → Settings; producers can override them.
- Beats with sales cannot be hard-deleted; they are archived so buyers keep their downloads.
- Free downloads deliver the tagged preview and are recorded as zero-value orders.
- Next.js keeps recently visited pages alive, as they were left (Cache Components). A beat or pack still being filled in is there when the producer comes back to Upload; once one is saved, the form starts over (with a new id) as the page is left, so the next upload starts empty (`BeatForm`, `PackForm`).
