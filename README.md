<h1 align="center">SupaSecure</h1>

<p align="center"><b>The row level security game.</b> Hack a broken Supabase app, then write the one rule that fixes it.</p>

<p align="center">
  🏆 Top 3 at <a href="https://luma.com/supabase-builder-day-toronto">Supabase Builder Day, Toronto</a>
</p>

<p align="center">
  <a href="https://supa-secure.vercel.app"><b>Play it live →</b></a>
</p>

<p align="center">
  <img src="docs/landing.jpg" alt="SupaSecure landing page" width="100%" />
</p>

## Playthrough

<p align="center">
  <img src="docs/demo.gif" alt="Solo mode, level 1: the attacker dumps every row, the player writes auth.uid() = owner, and the vault is secured" width="640" />
</p>

Level 1 in solo mode: the policy says `true`, so the attacker dumps every row. Write `auth.uid() = owner`, deploy, and the next attack comes back empty.

## What it is

Most Supabase data leaks come down to one missing or wrong row level security (RLS) policy. SupaSecure lets you feel that in about 60 seconds: you see your data get stolen, write the policy, and watch the same attack fail.

### Solo mode: [`/solo`](https://supa-secure.vercel.app/solo)

No signup, runs in the browser.

- **Classic**: 5 levels with hints and presets.
- **Hard**: no presets, hints cost double, 1.5× points.
- **Daily**: 3 levels, the same for everyone each day, with a streak.
- Every level is **hack, then fix**, and ends with copy-paste SQL for your own project and a shareable result card.

| Level | Lesson |
|---|---|
| 1 · Lock it | `using (true)` is an open door. Tie every row to its owner. |
| 2 · Team vault | `authenticated` is not a team. Check membership. |
| 3 · Public + private | Mixed tables need both halves: what everyone sees, and what only the owner sees. |
| 4 · The self-invite | Whoever can write the membership table controls the vault. |
| 5 · The fake admin | Roles belong in `app_metadata`, not user-editable `user_metadata`. |

### Live multiplayer: [`/host`](https://supa-secure.vercel.app/host) + [`/play`](https://supa-secure.vercel.app/play)

<p align="center">
  <img src="docs/host.jpg" alt="Host screen with QR code, live stats, leaderboard and attack log" width="100%" />
</p>

- **Big screen (`/host`)**: QR code to join, live leaderboard, attack feed, and a **Launch attack** button (or auto-attack every 30s).
- **Phones (`/play`)**: players join anonymously, get a private `vault_*` table holding a `FLAG{...}`, and write RLS conditions to protect it.
- **Attacker**: the `attack` edge function tries to read every vault as a logged-out visitor (`anon`) and as another user (`mallory`), and on level 4 tries to add Mallory to the vault's members table. Claude explains each crack in the feed. A vault is **safe** only if every attack fails *and* the owner can still read their own flag.

## Stack

Next.js 16 · React 19 · Tailwind CSS v4 · Supabase (Postgres RLS, anonymous auth, Realtime, Edge Functions) · Claude · Vercel

## Run it

```bash
cp .env.example .env.local   # NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
npm install
npm run dev                  # http://localhost:3000
```

Solo mode works without Supabase. For multiplayer, the Supabase project needs:

1. The migrations in [`supabase/migrations/`](supabase/migrations) applied.
2. Anonymous sign-ins turned on, and a `mallory` auth user.
3. The [`attack`](supabase/functions/attack) function deployed with secrets `MALLORY_EMAIL` and `MALLORY_PASSWORD` (and optionally `ANTHROPIC_API_KEY`; without it the feed uses built-in explanations).

On Vercel, set the same two `NEXT_PUBLIC_` variables and redeploy.

<details>
<summary><b>Running a live round</b></summary>

1. Open `/host` on the projector and have everyone scan the QR code.
2. Press **Launch attack** once people have deployed rules, or switch on auto-attack.
3. Between rounds, run `select reset_game();` in the Supabase SQL editor (drops every vault, clears players and attacks). Players reload `/play` to rejoin.

</details>
