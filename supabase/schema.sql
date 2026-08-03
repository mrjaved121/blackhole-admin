-- Project Blackhole Admin Dashboard — Supabase schema
--
-- Run this in the Supabase SQL editor (Project -> SQL Editor -> New query)
-- before setting DATA_SOURCE=supabase in .env.local. It matches the column
-- names src/lib/supabase/mappers.ts expects.

create extension if not exists pgcrypto;

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  email text not null unique,
  status text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  vip_tier text not null default 'bronze' check (vip_tier in ('bronze', 'silver', 'gold', 'platinum')),
  credit_balance numeric not null default 0,
  total_wagered numeric not null default 0,
  total_deposited numeric not null default 0,
  games_played integer not null default 0,
  country text not null default 'Unknown',
  joined_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);

create table if not exists games (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in ('slots', 'table', 'arcade', 'puzzle')),
  status text not null default 'active' check (status in ('active', 'disabled', 'maintenance')),
  rtp numeric not null check (rtp > 0 and rtp <= 100),
  total_sessions integer not null default 0,
  total_wagered numeric not null default 0,
  total_payout numeric not null default 0,
  release_date date not null default current_date,
  accent_seed integer not null default 0,
  -- Which built-in mobile-app screen this row plays as, if any. Null means
  -- a "coming soon" catalog entry with no real screen behind it yet. See
  -- src/app/api/public/games (the Lobby's catalog feed).
  app_entry_point text check (app_entry_point in ('slots', 'crash', 'wheel', 'scratch', 'crossing'))
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  game_id uuid references games(id) on delete set null,
  type text not null check (type in ('deposit', 'withdrawal', 'wager', 'payout', 'bonus')),
  status text not null default 'completed' check (status in ('completed', 'pending', 'failed', 'reversed')),
  amount numeric not null,
  -- Freeform context for admin-initiated transactions (e.g. why a 'bonus'
  -- balance adjustment was made) — null for ordinary gameplay transactions.
  note text,
  created_at timestamptz not null default now()
);

create index if not exists transactions_created_at_idx on transactions (created_at desc);
create index if not exists transactions_player_id_idx on transactions (player_id);

-- Powers the admin "Help & Support" page: short text entries shown in the
-- mobile app, ordered by display_order (ties broken by newest first).
create table if not exists news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists news_display_order_idx on news (display_order, created_at desc);

-- Generic keyed singleton text content — one row per named piece of
-- app-wide copy, editable from admin. Not currently used by any admin
-- page (see purchase_guides below for the "How to Buy" CMS, which needed
-- a list of entries rather than one singleton block) — kept as reusable
-- infrastructure for the next single-block content need. Not a payment
-- system either way — just admin-editable text the mobile app displays
-- as-is.
create table if not exists app_content (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  title text,
  content text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Powers the admin "How to Buy" CMS: multiple purchase-method/FAQ entries
-- shown in the mobile app, same shape/ordering as `news` above. Not a
-- payment system — just admin-editable text (src/app/dashboard/how-to-buy).
create table if not exists purchase_guides (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists purchase_guides_display_order_idx on purchase_guides (display_order, created_at desc);

-- Multiplier Climb (crash game): players get an extra guest_id so the
-- mobile app's public gameplay API (src/app/api/games/crash/*) can
-- find-or-create a player row without an admin-style signup, and rounds
-- get their own table. See src/lib/crash/engine.ts for the provably-fair
-- crash-point algorithm and src/lib/supabase/supabaseCrashRepository.ts
-- for how these are read/written.
alter table players add column if not exists guest_id text unique;

-- Once a player signs in via Supabase Auth (see blackhole_app's
-- features/auth), src/app/api/public/players/link links their verified
-- identity to this guest_id's player row so admin can find/credit a real,
-- portable account instead of an anonymous per-device guest. One canonical
-- player row per auth account; every gameplay call after that resolves by
-- this user_id (see src/lib/supabase/playerResolution.ts) rather than
-- guest_id, which is what makes balances portable across devices.
alter table players add column if not exists user_id uuid references auth.users(id) on delete set null;
create unique index if not exists players_user_id_idx on players (user_id) where user_id is not null;

-- Self-reported at sign-up (blackhole_app's login_screen.dart) — required,
-- but NOT SMS-verified; no SMS provider is connected to this project.
-- resolvePlayer() (src/lib/supabase/playerResolution.ts) requires every
-- account to have one on file (read fresh from the auth user's metadata,
-- not this mirrored column) before any game route will serve it.
alter table players add column if not exists phone text unique;

-- The slot machine's balance + bonus-mechanic state (see
-- supabaseSlotsRepository.ts and src/lib/games/slots.ts). Kept separate
-- from credit_balance (Multiplier Climb's economy) deliberately — the two
-- games' coins aren't merged. slot_jackpot_pot is per-player (mirrors the
-- old client-local jackpot exactly, just moved server-side) rather than a
-- platform-wide shared pot.
alter table players add column if not exists slot_balance numeric not null default 100;
alter table players add column if not exists slot_free_spins_remaining integer not null default 0;
alter table players add column if not exists slot_loss_streak integer not null default 0;
alter table players add column if not exists slot_jackpot_pot numeric not null default 500;

create table if not exists crash_rounds (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  bet_amount numeric not null,
  growth_rate numeric not null,
  crash_point numeric not null,
  -- The RTP/instant-crash-rate settings live when this round started (see
  -- src/lib/crash/engine.ts's computeCrashPoint) — stored per-round, not
  -- read from crash_settings at reveal time, so a later settings change
  -- can't retroactively change what a past round's provably-fair reveal is
  -- supposed to reproduce.
  rtp numeric not null default 95,
  instant_crash_rate numeric not null default 6,
  server_seed text not null,
  server_seed_hash text not null,
  status text not null default 'pending' check (status in ('pending', 'collected', 'crashed')),
  payout numeric,
  resolved_multiplier numeric,
  started_at timestamptz not null default now(),
  resolved_at timestamptz,
  -- True only for a round an admin ended via the emergency-stop "refund
  -- all" action (src/app/api/games/crash/emergency-stop) — status is still
  -- 'crashed' (never a win) but payout equals the full bet back rather
  -- than a genuine outcome. See CrashRepository.emergencyStopAll.
  voided boolean not null default false
);

create index if not exists crash_rounds_player_id_idx on crash_rounds (player_id);

-- Admin-adjustable, global (not per-player) Multiplier Climb parameters —
-- see src/lib/crash/engine.ts for the option sets/ranges these are
-- validated against and supabaseCrashSettingsRepository.ts for how this
-- singleton row is read/written. Changes only affect rounds started after
-- the change — see crash_rounds.rtp/instant_crash_rate above.
create table if not exists crash_settings (
  id text primary key default 'default',
  rtp numeric not null default 95,
  instant_crash_rate numeric not null default 6,
  min_bet numeric not null default 20,
  max_bet numeric not null default 500,
  updated_at timestamptz not null default now()
);

insert into crash_settings (id) values ('default') on conflict (id) do nothing;

-- Multiplier Crossing (road-crossing multiplier game): a single round is
-- crossed one lane at a time (see src/app/api/games/crossing/advance) rather
-- than crash's continuous-time flight, so there's no growth_rate/crash_point
-- — instead each round snapshots the lane_count/bust_pct/rtp it was minted
-- with (same rationale as crash_rounds.rtp) and tracks current_lane as the
-- player advances. See src/lib/crossing/engine.ts for the provably-fair
-- per-lane draw and src/lib/supabase/supabaseCrossingRepository.ts.
create table if not exists crossing_rounds (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  bet_amount numeric not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'hardcore')),
  lane_count integer not null,
  bust_pct numeric not null,
  rtp numeric not null default 95,
  client_seed text not null,
  server_seed text not null,
  server_seed_hash text not null,
  -- 0 = no lane attempted yet; 1..lane_count = lanes survived so far.
  current_lane integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'collected', 'busted')),
  payout numeric,
  resolved_multiplier numeric,
  started_at timestamptz not null default now(),
  resolved_at timestamptz,
  -- See crash_rounds.voided — an admin emergency-stop refund, never a
  -- targeted individual outcome.
  voided boolean not null default false
);

create index if not exists crossing_rounds_player_id_idx on crossing_rounds (player_id);

-- Admin-adjustable, global (not per-player) Multiplier Crossing parameters —
-- see src/lib/crossing/engine.ts for the option sets/ranges these are
-- validated against. max_win is a new mechanism crash has no equivalent of:
-- an absolute payout cap applied at cash-out/resolution time, independent of
-- rtp (see supabaseCrossingRepository.ts).
create table if not exists crossing_settings (
  id text primary key default 'default',
  rtp numeric not null default 95,
  min_bet numeric not null default 20,
  max_bet numeric not null default 500,
  max_win numeric not null default 100000,
  easy_bust_pct numeric not null default 6,
  medium_bust_pct numeric not null default 9,
  hard_bust_pct numeric not null default 13,
  hardcore_bust_pct numeric not null default 20,
  updated_at timestamptz not null default now()
);

insert into crossing_settings (id) values ('default') on conflict (id) do nothing;

-- Slot machine spin log (see supabaseSlotsRepository.ts). The RNG outcome
-- is decided server-side (src/lib/games/slots.ts) — the mobile app only
-- renders whatever a spin's response contains, same as crash/crossing.
create table if not exists spin_history (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  bet integer not null,
  win_amount integer not null default 0,
  is_win boolean not null default false,
  jackpot_hit boolean not null default false,
  outcome text not null,
  symbols text[] not null,
  created_at timestamptz not null default now()
);

create index if not exists spin_history_player_id_idx on spin_history (player_id, created_at desc);

-- Shared round log for server-authoritative "single decision" games —
-- Lucky Wheel and Scratch Card (see src/lib/games/wheel.ts,
-- src/lib/games/scratch.ts, supabaseGameRoundRepository.ts). Unlike
-- crash_rounds, every row here resolves instantly in one request — there's
-- no pending/collect step — so there's no status column.
create table if not exists game_rounds (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  game_type text not null check (game_type in ('wheel', 'scratch')),
  bet_amount integer not null,
  win_amount integer not null default 0,
  result jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists game_rounds_player_id_idx on game_rounds (player_id, created_at desc);

-- Admin-adjustable, global parameters for Lucky Wheel, Scratch Card, and
-- the Slot Machine — same "singleton row keyed 'default'" shape as
-- crash_settings/crossing_settings, but simpler: these 3 games resolve
-- instantly in one request (no in-flight round to snapshot rtp onto), so
-- there's no per-round rtp column to keep a settings change from
-- retroactively affecting an already-decided outcome the way crash_rounds/
-- crossing_rounds need. See src/lib/games/{wheel,scratch,slots}.ts for how
-- rtp is actually applied (weight-tuning, not a payout multiplier — see
-- those files' doc comments) and their validate*SettingsPatch functions
-- for the option sets/ranges these are checked against.
create table if not exists wheel_settings (
  id text primary key default 'default',
  rtp numeric not null default 92,
  min_bet numeric not null default 10,
  max_bet numeric not null default 500,
  updated_at timestamptz not null default now()
);

insert into wheel_settings (id) values ('default') on conflict (id) do nothing;

create table if not exists scratch_settings (
  id text primary key default 'default',
  rtp numeric not null default 92,
  min_bet numeric not null default 10,
  max_bet numeric not null default 500,
  updated_at timestamptz not null default now()
);

insert into scratch_settings (id) values ('default') on conflict (id) do nothing;

create table if not exists slot_settings (
  id text primary key default 'default',
  rtp numeric not null default 92,
  min_bet numeric not null default 10,
  max_bet numeric not null default 1000,
  updated_at timestamptz not null default now()
);

insert into slot_settings (id) values ('default') on conflict (id) do nothing;

-- Admins authenticate via Supabase Auth (auth.users). This table supplies
-- the display name + role the dashboard shows; supabaseAuthRepository looks
-- up a row here after auth.signInWithPassword succeeds, and treats a missing
-- row as "not provisioned as an admin" (sign-in denied).
create table if not exists admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null default 'admin' check (role in ('superadmin', 'admin', 'analyst'))
);

-- Append-only record of admin actions — who changed what, when, on which
-- record. `admin_id`/`admin_name`/`admin_email` are denormalized (captured
-- at write time) rather than joined from admin_profiles/auth.users, so a
-- log entry stays fully readable even after the acting admin's account is
-- renamed or removed. `detail` is a freeform bag (e.g. `{patch: {...}}` for
-- a settings change, `{from, to}` for a status change) — shape depends on
-- `action`, there's no fixed schema per action the way a typed table would
-- need. See src/lib/auditLog.ts for the write-side helper every mutating
-- route calls through.
create table if not exists admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  admin_name text not null,
  admin_email text not null,
  action text not null,
  target_type text not null,
  target_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_at_idx on admin_audit_log (created_at desc);

-- Platform-wide kill switch — distinct from crash_settings/crossing_
-- settings' per-game emergency-stop (which voids only currently in-flight
-- rounds for that one game): when `maintenance_mode` is true, every
-- player-facing play/bet endpoint across all 5 games rejects new activity
-- with a friendly maintenance message before touching any game logic. See
-- src/lib/maintenanceMode.ts.
create table if not exists platform_settings (
  id text primary key default 'default',
  maintenance_mode boolean not null default false,
  maintenance_message text not null default 'The platform is temporarily down for maintenance. Please check back soon.',
  updated_at timestamptz not null default now()
);

insert into platform_settings (id) values ('default') on conflict (id) do nothing;

-- Server-side rewards catalog — missions/achievements/daily bonus were
-- previously 100% client-side hardcoded Dart consts, with the mobile app
-- self-reporting "I completed this, pay me N coins" to /api/slots/bonus
-- and the server trusting it blindly (no catalog, no progress check). This
-- replaces that: the server now owns the catalog and independently
-- verifies progress against its own round-history tables (crash_rounds/
-- crossing_rounds/spin_history/game_rounds) before paying out — see
-- src/lib/rewards/progress.ts.
--
-- `metric` values (checked against src/lib/rewards/types.ts's RewardMetric
-- union, not a DB constraint, since Postgres check-in-list and the TS
-- union would just be two places to keep in sync — the API routes
-- validate instead):
--   slots_spins, slots_wins, slots_lifetime_winnings, slots_jackpots,
--   slots_best_single_win, any_game_rounds, any_game_wins,
--   any_game_big_wins, games_explored
create table if not exists mission_definitions (
  id text primary key,
  title text not null,
  metric text not null,
  target integer not null check (target > 0),
  reward_coins integer not null check (reward_coins > 0),
  period text not null check (period in ('daily', 'weekly')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Seeded with the exact 9 missions that were previously hardcoded in
-- lib/features/missions/domain/entities/mission_definition.dart, so
-- existing players see the same catalog after the switch to server-owned
-- definitions — admins can edit/add/deactivate from here on.
insert into mission_definitions (id, title, metric, target, reward_coins, period) values
  ('daily_spin_10', 'Spin 10 Times', 'slots_spins', 10, 50, 'daily'),
  ('daily_win_500', 'Win 500 Coins', 'slots_lifetime_winnings', 500, 100, 'daily'),
  ('daily_win_3', 'Win 3 Spins', 'slots_wins', 3, 75, 'daily'),
  ('weekly_spin_100', 'Play 100 Spins', 'slots_spins', 100, 300, 'weekly'),
  ('weekly_jackpot_1', 'Win the Jackpot Once', 'slots_jackpots', 1, 500, 'weekly'),
  ('daily_any_rounds_15', 'Play 15 Rounds (Any Game)', 'any_game_rounds', 15, 60, 'daily'),
  ('daily_any_wins_5', 'Win 5 Rounds (Any Game)', 'any_game_wins', 5, 80, 'daily'),
  ('weekly_any_rounds_150', 'Play 150 Rounds (Any Game)', 'any_game_rounds', 150, 350, 'weekly'),
  ('weekly_any_bigwin_1', 'Land a 5x+ Win (Any Game)', 'any_game_big_wins', 1, 400, 'weekly')
on conflict (id) do nothing;

-- Achievements are lifetime (no period column — a target is checked
-- against all-time history, never reset) and, unlike the original
-- client-only version, CAN pay out: reward_coins defaults to 0 (cosmetic
-- badge only, preserving today's behavior) but an admin can set one.
create table if not exists achievement_definitions (
  id text primary key,
  title text not null,
  description text not null,
  metric text not null,
  target integer not null check (target > 0),
  reward_coins integer not null default 0 check (reward_coins >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Seeded with the exact 9 achievements previously hardcoded in
-- lib/features/achievements/domain/entities/achievement_definition.dart.
-- One deliberate fix vs. the original: "Big Spender" was keyed off
-- `bestWinToday`, a client-local stat that resets daily — meaning the
-- original achievement could unlock and then silently *relock* the next
-- day, contradicting "achievement" as a permanent unlock. slots_best_
-- single_win here is lifetime (no period), fixing that.
insert into achievement_definitions (id, title, description, metric, target) values
  ('first_win', 'First Win', 'Win your first spin', 'slots_wins', 1),
  ('century_club', '100 Spins', 'Play 100 total spins', 'slots_spins', 100),
  ('jackpot_winner', 'Jackpot Winner', 'Hit the jackpot once', 'slots_jackpots', 1),
  ('lucky_streak', 'Lucky Player', 'Win 10 spins total', 'slots_wins', 10),
  ('high_roller', 'High Roller', 'Earn 1,000 lifetime coins', 'slots_lifetime_winnings', 1000),
  ('big_spender', 'Big Win', 'Win 500+ coins in a single spin', 'slots_best_single_win', 500),
  ('explorer', 'Explorer', 'Play at least one round of every game', 'games_explored', 5),
  ('century_club_any_game', 'Century Club (Any Game)', 'Play 100 rounds across any games combined', 'any_game_rounds', 100),
  ('big_winner_any_game', 'Big Winner', 'Land a win worth 5x your stake in any game', 'any_game_big_wins', 1)
on conflict (id) do nothing;

create table if not exists daily_bonus_settings (
  id text primary key default 'default',
  required_rounds integer not null default 10,
  reward_coins integer not null default 100,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into daily_bonus_settings (id) values ('default') on conflict (id) do nothing;

-- Idempotent claim ledger — the uniqueness constraint is what makes a
-- claim safe to attempt twice (e.g. a retried request after a dropped
-- response): the second attempt just fails the unique check instead of
-- double-paying. `period_start` is the calendar period's start (UTC
-- midnight for daily, UTC Monday midnight for weekly) for missions/daily
-- bonus; achievements use a fixed epoch sentinel ('epoch'::timestamptz)
-- since they never repeat, so a given (player, achievement) pair can only
-- ever have one row regardless of when it's claimed.
create table if not exists reward_claims (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  catalog_type text not null check (catalog_type in ('mission', 'achievement', 'daily_bonus')),
  catalog_id text not null,
  period_start timestamptz not null,
  reward_coins integer not null,
  created_at timestamptz not null default now(),
  unique (player_id, catalog_type, catalog_id, period_start)
);

create index if not exists reward_claims_player_id_idx on reward_claims (player_id);

-- The app talks to Supabase with the service-role key (server-only route
-- handlers, never shipped to the browser), which bypasses RLS by design.
-- Enable RLS with no public policies so these tables stay inaccessible to
-- the anon/authenticated roles used by any future client-side access.
alter table players enable row level security;
alter table games enable row level security;
alter table transactions enable row level security;
alter table admin_profiles enable row level security;
alter table crash_rounds enable row level security;
alter table crash_settings enable row level security;
alter table crossing_rounds enable row level security;
alter table crossing_settings enable row level security;
alter table news enable row level security;
alter table spin_history enable row level security;
alter table app_content enable row level security;
alter table game_rounds enable row level security;
alter table purchase_guides enable row level security;
alter table wheel_settings enable row level security;
alter table scratch_settings enable row level security;
alter table slot_settings enable row level security;
alter table admin_audit_log enable row level security;
alter table platform_settings enable row level security;
alter table mission_definitions enable row level security;
alter table achievement_definitions enable row level security;
alter table daily_bonus_settings enable row level security;
alter table reward_claims enable row level security;

-- After creating an admin user (Supabase Dashboard -> Authentication -> Add
-- user, or supabase.auth.admin.createUser), provision them as an admin:
--
--   insert into admin_profiles (user_id, name, role)
--   values ('<auth-user-uuid>', 'Jane Doe', 'admin');

-- Atomically decides "join this player's existing still-flying round, or
-- start a fresh one" for Multiplier Climb's dual-bet-slot feature. Replaces
-- the old JS-side read-then-insert (findJoinableRound + a separate insert
-- in supabaseCrashRepository.placeBet), which had a real race: two placeBet
-- calls for the same player firing concurrently (literally "tap both bet
-- panels at once") could both read "no joinable round" before either had
-- inserted, landing the two panels on two *different* crash points even
-- though the app's shared graph assumes concurrent panels are always
-- numerically identical. pg_advisory_xact_lock, keyed on the player, makes
-- the decide-then-insert atomic for that one player's concurrent requests
-- only — it never blocks a different player's bet.
create or replace function crash_reserve_round(
  p_round_id uuid,
  p_player_id uuid,
  p_bet_amount numeric,
  p_growth_rate numeric,
  p_crash_point numeric,
  p_rtp numeric,
  p_instant_crash_rate numeric,
  p_server_seed text,
  p_server_seed_hash text
) returns crash_rounds
language plpgsql
as $$
declare
  v_existing crash_rounds;
  v_result crash_rounds;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_player_id::text, 0));

  -- Same "last 5 rounds, most recent still-joinable one" semantics as the
  -- old findJoinableRound: a round is joinable while its hidden crash time
  -- hasn't passed yet, regardless of whether it's already been collected
  -- (the underlying rocket keeps climbing for anyone still riding it).
  select cr.* into v_existing
  from (
    select * from crash_rounds
    where player_id = p_player_id
    order by started_at desc
    limit 5
  ) cr
  where extract(epoch from (now() - cr.started_at)) < (ln(cr.crash_point) / p_growth_rate)
  order by cr.started_at desc
  limit 1;

  if v_existing.id is not null then
    insert into crash_rounds (
      id, player_id, bet_amount, growth_rate, crash_point, rtp, instant_crash_rate,
      server_seed, server_seed_hash, started_at, status
    ) values (
      p_round_id, p_player_id, p_bet_amount, p_growth_rate, v_existing.crash_point, v_existing.rtp,
      v_existing.instant_crash_rate, v_existing.server_seed, v_existing.server_seed_hash, v_existing.started_at, 'pending'
    )
    returning * into v_result;
  else
    insert into crash_rounds (
      id, player_id, bet_amount, growth_rate, crash_point, rtp, instant_crash_rate,
      server_seed, server_seed_hash, started_at, status
    ) values (
      p_round_id, p_player_id, p_bet_amount, p_growth_rate, p_crash_point, p_rtp,
      p_instant_crash_rate, p_server_seed, p_server_seed_hash, now(), 'pending'
    )
    returning * into v_result;
  end if;

  return v_result;
end;
$$;

grant execute on function crash_reserve_round(
  uuid, uuid, numeric, numeric, numeric, numeric, numeric, text, text
) to service_role;
