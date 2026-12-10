# Supa Secure

A live multiplayer game that teaches Supabase row level security. Write RLS rules to protect your vault while a Claude-powered attacker tries to crack it.

Built for Supabase Builder Day.

## How it works

- **Big screen (`/host`)**: QR code to join, live leaderboard, attack feed, and the **Launch attack** button (plus auto-attack every 30s).
- **Phones (`/play`)**: players join anonymously, get a private `vault_*` table with a `FLAG{...}`, and write RLS conditions to protect it.
- **Attacker**: the `attack` edge function tries to read every vault as a logged-out visitor (`anon`) and as another user (`mallory`), and on level 4 tries to add Mallory to the vault's members table. A vault is **safe** only if every attack fails *and* the owner can still read their own flag.

Levels: 1 Lock it · 2 Team vault · 3 Public + private · 4 The self-invite.

**Solo mode (`/solo`)**: no signup. Classic, hard and daily modes, hack-then-fix, copy-paste SQL, shareable result card. Runs in the browser; scores are per-device.

## How to run the demo

1. **Vercel env vars** (Project → Settings → Environment Variables), then redeploy:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
2. **Supabase** (already set up on the live project): migrations in `supabase/migrations/` applied, anonymous sign-ins on, a `mallory` auth user, and the `attack` function deployed with secrets `MALLORY_EMAIL`, `MALLORY_PASSWORD` (and optionally `ANTHROPIC_API_KEY`; without it the feed uses built-in explanations).
3. **Start a round**: open `/host` on the projector, have everyone scan the QR code. Press **Launch attack** whenever people have deployed rules, or switch on auto-attack.
4. **Reset between rounds**: in the Supabase SQL editor run `select reset_game();` (drops every vault and clears players and attacks). Players then reload `/play` to rejoin.

Local dev: copy `.env.example` to `.env.local`, fill in the two values, `npm install && npm run dev`.
