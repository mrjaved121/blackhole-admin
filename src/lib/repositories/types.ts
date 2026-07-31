import type {
  AchievementDefinition,
  ActivityEvent,
  AdminAccountEntry,
  AdminRole,
  AdminUser,
  AppContent,
  AppContentInput,
  AuditLogEntry,
  DailyBonusSettings,
  MissionDefinition,
  NewAchievementInput,
  NewMissionInput,
  RewardClaimType,
  RewardsProgress,
  CrashBetFeedEntry,
  CrashHistoryEntry,
  CrashLeaderboard,
  CrashLiveStatus,
  CrashRoundPublic,
  CrashSettings,
  CrossingDifficulty,
  CrossingHistoryEntry,
  CrossingLeaderboard,
  CrossingLiveStatus,
  CrossingRoundPublic,
  CrossingSettings,
  Game,
  GamePopularity,
  GameRoundEntry,
  GameRoundStats,
  GameRoundType,
  KpiSummary,
  NewGameInput,
  NewNewsInput,
  NewPlayerInput,
  NewPurchaseGuideInput,
  NewsItem,
  Paginated,
  PlatformSettings,
  Player,
  PlayerStatus,
  PurchaseGuideEntry,
  RetentionCohort,
  ScratchSettings,
  SlotSpinEntry,
  SlotSpinPublic,
  SlotState,
  SlotStats,
  SlotsSettings,
  Transaction,
  TransactionStatus,
  TransactionType,
  TimeseriesPoint,
  WheelSettings,
} from "@/lib/types";

export interface PlayersListParams {
  search?: string;
  status?: PlayerStatus;
  page: number;
  pageSize: number;
}

export interface PlayersRepository {
  list(params: PlayersListParams): Promise<Paginated<Player>>;
  getById(id: string): Promise<Player | null>;
  /** Provisions a player with no device/login attached yet — e.g. a support or test account. Throws a plain, client-safe Error if `email` is already taken. */
  create(input: NewPlayerInput): Promise<Player>;
  updateStatus(id: string, status: PlayerStatus): Promise<Player>;
  /**
   * Credits (positive `amount`) or debits (negative) a player's balance,
   * clamped at 0, and records a `bonus`-type transaction for the audit
   * trail. Used by the admin "Add coins" action.
   */
  adjustBalance(id: string, params: { amount: number; note?: string }): Promise<Player>;
}

export interface TransactionsListParams {
  search?: string;
  type?: TransactionType;
  status?: TransactionStatus;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

export interface TransactionsRepository {
  list(params: TransactionsListParams): Promise<Paginated<Transaction>>;
}

export interface GamesRepository {
  list(): Promise<Game[]>;
  create(input: NewGameInput): Promise<Game>;
  update(id: string, patch: Partial<Game>): Promise<Game>;
  remove(id: string): Promise<void>;
}

/** Backs the admin "Help & Support" page (mobile-app text entries). */
export interface NewsRepository {
  list(): Promise<NewsItem[]>;
  create(input: NewNewsInput): Promise<NewsItem>;
  update(id: string, patch: Partial<NewsItem>): Promise<NewsItem>;
  remove(id: string): Promise<void>;
}

/** Backs the admin "How to Buy" CMS (mobile-app purchase-guide entries) — same shape/pattern as NewsRepository. */
export interface PurchaseGuideRepository {
  list(): Promise<PurchaseGuideEntry[]>;
  create(input: NewPurchaseGuideInput): Promise<PurchaseGuideEntry>;
  update(id: string, patch: Partial<PurchaseGuideEntry>): Promise<PurchaseGuideEntry>;
  remove(id: string): Promise<void>;
}

export interface AnalyticsRepository {
  getKpiSummary(): Promise<KpiSummary>;
  getRecentActivity(limit: number): Promise<ActivityEvent[]>;
  getRevenueTrend(days: number): Promise<TimeseriesPoint[]>;
  getPlayerGrowth(days: number): Promise<TimeseriesPoint[]>;
  getGamePopularity(): Promise<GamePopularity[]>;
  getRetentionCohorts(): Promise<RetentionCohort[]>;
}

export interface AuthRepository {
  signIn(email: string, password: string): Promise<AdminUser | null>;
}

/**
 * Server-side implementation of the Multiplier Climb crash game. The
 * mobile app never computes a crash point or a payout itself — it only
 * calls these operations and renders whatever they return. All methods
 * throw a plain `Error` (message is safe to surface to the client) on
 * invalid input/state — see the API routes under
 * src/app/api/games/crash/ for how those get mapped to HTTP responses.
 */
export interface CrashRepository {
  /**
   * Fetches (creating on first sight) the current balance. `accessToken`,
   * when present and valid, always takes priority over `guestId` — that's
   * what makes a signed-in account's balance portable across devices
   * instead of pinned to whichever device's guestId originally earned it.
   * An invalid/expired token falls back to `guestId` rather than erroring.
   */
  getOrCreatePlayerBalance(params: {
    guestId: string;
    accessToken?: string;
  }): Promise<{ playerId: string; balance: number }>;

  /**
   * Deducts betAmount and starts a new round. The returned round's
   * crashPoint/serverSeed are withheld until it resolves.
   */
  placeBet(params: { guestId: string; betAmount: number; accessToken?: string }): Promise<{
    round: CrashRoundPublic;
    balance: number;
  }>;

  /**
   * Cashes out `roundId`. If the (hidden) crash time has already passed,
   * settles it as a loss instead — a player can't out-run a slow network
   * request past the crash point.
   */
  collect(params: { guestId: string; roundId: string; accessToken?: string }): Promise<{
    round: CrashRoundPublic;
    balance: number;
  }>;

  /** Reconciliation after the app backgrounds/reopens mid-round. */
  getState(params: {
    guestId: string;
    roundId: string;
    accessToken?: string;
  }): Promise<CrashRoundPublic | null>;

  /**
   * Ensures a canonical player row exists for `userId`, adopting this
   * device's guest balance into it the *first* time an account links
   * (so signing up doesn't erase progress already made as a guest).
   * Idempotent, and safe to call from any device: once linked, every
   * gameplay call authenticates by `accessToken` (see the other methods),
   * so a second device automatically reaches the same account balance
   * without needing its own guest progress merged in.
   */
  linkAccount(params: {
    guestId: string;
    userId: string;
    email: string;
    displayName?: string;
  }): Promise<{ playerId: string; balance: number }>;

  /**
   * A player's past resolved rounds (collected or crashed), most recent
   * first — backs the mobile app's round history strip. `pending` rounds
   * are never included.
   */
  getHistory(params: {
    guestId: string;
    accessToken?: string;
    page: number;
    pageSize: number;
  }): Promise<Paginated<CrashHistoryEntry>>;

  /** Platform-wide activity + top rounds — no guestId/accessToken, this isn't per-player. */
  getLeaderboard(): Promise<CrashLeaderboard>;

  /** Admin-only: every currently still-flying round across all players — backs the live round monitor. */
  getLiveRounds(): Promise<CrashLiveStatus>;

  /**
   * Public, already-redacted "who's playing right now" feed — recent bets
   * across all players, active or just-resolved. Backs the mobile app's
   * Live Members/Live Stats/Live Leaderboard widgets; unlike getLiveRounds
   * this is safe to expose with no admin session, and unlike getLeaderboard
   * it includes still-pending (active) bets, not just resolved ones.
   */
  getLiveBets(): Promise<CrashBetFeedEntry[]>;

  /**
   * Admin-only emergency stop: voids and fully refunds every currently
   * still-flying round platform-wide (never a targeted win/loss for one
   * player — see the doc comment on CrashRoundPublic.voided). Meant for
   * "something's wrong, pause the game" situations, not for shaping any
   * individual round's outcome.
   */
  emergencyStopAll(): Promise<{ voidedCount: number; refundedTotal: number }>;
}

/**
 * Admin-adjustable global Multiplier Climb parameters — see
 * src/lib/crash/engine.ts for validation rules and src/lib/types.ts's
 * CrashSettings for field docs.
 */
export interface CrashSettingsRepository {
  get(): Promise<CrashSettings>;
  /** Validates against engine.ts's option sets/ranges (throws a plain, client-safe Error on failure) before persisting. */
  update(patch: Partial<Pick<CrashSettings, "rtp" | "instantCrashRate" | "minBet" | "maxBet">>): Promise<CrashSettings>;
}

/** Admin-adjustable Lucky Wheel parameters — see src/lib/games/wheel.ts for validation rules/RTP tuning. */
export interface WheelSettingsRepository {
  get(): Promise<WheelSettings>;
  update(patch: Partial<Pick<WheelSettings, "rtp" | "minBet" | "maxBet">>): Promise<WheelSettings>;
}

/** Admin-adjustable Scratch Card parameters — see src/lib/games/scratch.ts for validation rules/RTP tuning. */
export interface ScratchSettingsRepository {
  get(): Promise<ScratchSettings>;
  update(patch: Partial<Pick<ScratchSettings, "rtp" | "minBet" | "maxBet">>): Promise<ScratchSettings>;
}

/** Admin-adjustable Slot Machine parameters — see src/lib/games/slots.ts for validation rules/RTP tuning. */
export interface SlotsSettingsRepository {
  get(): Promise<SlotsSettings>;
  update(patch: Partial<Pick<SlotsSettings, "rtp" | "minBet" | "maxBet">>): Promise<SlotsSettings>;
}

/**
 * Server-side implementation of Multiplier Crossing. The mobile app never
 * decides whether a lane busts or what a round pays out — it only calls
 * these operations and renders whatever they return. Unlike CrashRepository
 * (continuous-time, client-rendered multiplier, single `collect`), a round
 * here advances one lane at a time via explicit `advance` calls, since each
 * lane's outcome must stay hidden until the server reveals it — see
 * src/app/api/games/crossing/ for how these map to HTTP responses.
 */
export interface CrossingRepository {
  /** Fetches (creating on first sight) the current balance — shares the same `players` row/credit_balance as CrashRepository. */
  getOrCreatePlayerBalance(params: {
    guestId: string;
    accessToken?: string;
  }): Promise<{ playerId: string; balance: number }>;

  /**
   * Deducts betAmount and starts a new round at the given difficulty.
   * Rejects if this player already has a pending round — unlike crash,
   * there's no "join an existing flight" concept, only one round in
   * flight per player at a time.
   */
  placeBet(params: {
    guestId: string;
    betAmount: number;
    difficulty: CrossingDifficulty;
    clientSeed: string;
    accessToken?: string;
  }): Promise<{ round: CrossingRoundPublic; balance: number }>;

  /**
   * Reveals the outcome of exactly one lane (`currentLane + 1`). On bust,
   * settles the round as a loss and reveals `serverSeed`. On survive,
   * advances `currentLane` and, if that was the final lane, auto-resolves
   * as a win at the ladder's last multiplier (revealing `serverSeed`) —
   * otherwise leaves the round `pending` for another advance or a cashout.
   */
  advance(params: { guestId: string; roundId: string; accessToken?: string }): Promise<{
    round: CrossingRoundPublic;
    balance: number;
  }>;

  /** Cashes out at the current lane's multiplier. Requires currentLane >= 1. */
  cashout(params: { guestId: string; roundId: string; accessToken?: string }): Promise<{
    round: CrossingRoundPublic;
    balance: number;
  }>;

  /** Reconciliation after the app backgrounds/reopens mid-round. */
  getState(params: {
    guestId: string;
    roundId: string;
    accessToken?: string;
  }): Promise<CrossingRoundPublic | null>;

  /** Same semantics as CrashRepository.linkAccount — promotes a guest row to an account row, merging balance. */
  linkAccount(params: {
    guestId: string;
    userId: string;
    email: string;
    displayName?: string;
  }): Promise<{ playerId: string; balance: number }>;

  /** A player's past resolved rounds (collected or busted), most recent first. `pending` rounds are never included. */
  getHistory(params: {
    guestId: string;
    accessToken?: string;
    page: number;
    pageSize: number;
  }): Promise<Paginated<CrossingHistoryEntry>>;

  /** Platform-wide activity — no guestId/accessToken, this isn't per-player. */
  getLeaderboard(): Promise<CrossingLeaderboard>;

  /** Admin-only: every currently-pending round across all players — backs the live round monitor. */
  getLiveRounds(): Promise<CrossingLiveStatus>;

  /** Admin-only emergency stop: voids and fully refunds every currently-pending round platform-wide. See CrashRepository.emergencyStopAll — same "never a targeted individual outcome" guarantee. */
  emergencyStopAll(): Promise<{ voidedCount: number; refundedTotal: number }>;
}

/**
 * Admin-adjustable global Multiplier Crossing parameters — see
 * src/lib/crossing/engine.ts for validation rules.
 */
export interface CrossingSettingsRepository {
  get(): Promise<CrossingSettings>;
  /** Validates against engine.ts's option sets/ranges (throws a plain, client-safe Error on failure) before persisting. */
  update(
    patch: Partial<
      Pick<CrossingSettings, "rtp" | "minBet" | "maxBet" | "maxWin" | "easyBustPct" | "mediumBustPct" | "hardBustPct" | "hardcoreBustPct">
    >,
  ): Promise<CrossingSettings>;
}

/**
 * Server-side implementation of the slot machine. Like CrashRepository,
 * the mobile app never computes a spin itself — the RNG lives in
 * src/lib/games/slots.ts; this repository is the bet-validate/balance/
 * jackpot/free-spin/transaction plumbing around it. Kept as its own
 * repository (rather than folded into GameRoundRepository) because it
 * owns two bits of state wheel/scratch don't have: a per-player jackpot
 * pot and a free-spin/loss-streak bonus mechanic.
 */
export interface SlotsRepository {
  /** Fetches (creating on first sight) the current slot state — mirrors CrashRepository.getOrCreatePlayerBalance. */
  getOrCreatePlayerState(params: { guestId: string; accessToken?: string }): Promise<SlotState & { playerId: string }>;

  /**
   * Validates the bet (skipped if a free spin is being consumed), decides
   * the outcome via src/lib/games/slots.ts, applies payout/jackpot/
   * free-spin/loss-streak bookkeeping, and logs the result. Throws a
   * plain, client-safe Error if the bet exceeds the balance and no free
   * spin is available. `settings` is fetched by the caller (see
   * GameRoundRepository.play's doc comment for why).
   */
  play(params: {
    guestId: string;
    accessToken?: string;
    bet: number;
    settings: { rtp: number; minBet: number; maxBet: number };
  }): Promise<{ spin: SlotSpinPublic } & SlotState>;

  /**
   * Credits `amount` to slot_balance outside the spin flow — mission
   * rewards, achievement/daily-bonus claims, etc. Exists because
   * slot_balance is otherwise fully server-authoritative (see `play`); a
   * client-only balance bump would just get overwritten by the next spin
   * or state fetch. `reason` is freeform (e.g. `"mission:daily_spin_10"`),
   * stored as the transaction's note for admin visibility, not validated.
   */
  grantBonus(params: { guestId: string; accessToken?: string; amount: number; reason: string }): Promise<SlotState>;

  getStats(playerId: string): Promise<SlotStats>;

  getHistory(playerId: string, params: { page: number; pageSize: number }): Promise<Paginated<SlotSpinEntry>>;
}

/** Backs generic keyed singleton text content (e.g. "How to Buy Credits"). */
export interface AppContentRepository {
  /** Null if this key has never been saved yet. */
  getByKey(key: string): Promise<AppContent | null>;
  /** Creates the row on first save, updates it otherwise. */
  upsert(key: string, input: AppContentInput): Promise<AppContent>;
}

/**
 * Unified backend for Lucky Wheel and Scratch Card — both are
 * server-authoritative "single decision" games (bet in, one RNG
 * resolution, result out), unlike CrashRepository (multi-step
 * bet/collect) or SlotsRepository (outcome decided client-side). The
 * actual RNG lives in src/lib/games/wheel.ts and scratch.ts; this
 * repository is the shared bet-validate/balance/transaction/logging
 * plumbing around whichever one `gameType` selects.
 */
export interface GameRoundRepository {
  play(params: {
    gameType: GameRoundType;
    guestId: string;
    accessToken?: string;
    bet: number;
    /** Fetched by the caller (see src/lib/games/resolveGameRoundOutcome.ts's doc comment for why). */
    settings: { rtp: number; minBet: number; maxBet: number };
  }): Promise<{ result: unknown; winAmount: number; newBalance: number; transactionId: string }>;

  getStats(playerId: string, gameType: GameRoundType): Promise<GameRoundStats>;

  getHistory(
    playerId: string,
    gameType: GameRoundType,
    params: { page: number; pageSize: number },
  ): Promise<Paginated<GameRoundEntry>>;
}

export interface AuditLogListParams {
  targetType?: string;
  action?: string;
  page: number;
  pageSize: number;
}

export interface AuditLogRepository {
  list(params: AuditLogListParams): Promise<Paginated<AuditLogEntry>>;

  /**
   * Fire-and-forget from the caller's perspective — src/lib/auditLog.ts
   * wraps this in a try/catch so a logging failure never blocks the
   * mutation it's recording. Takes the acting AdminUser directly (rather
   * than just an id) since admin_name/admin_email are denormalized at
   * write time — see admin_audit_log's schema doc comment for why.
   */
  record(entry: {
    admin: AdminUser;
    action: string;
    targetType: string;
    targetId?: string;
    detail?: Record<string, unknown>;
  }): Promise<void>;
}

/** Admin-adjustable platform-wide kill switch — see supabase/schema.sql's platform_settings doc comment. */
export interface PlatformSettingsRepository {
  get(): Promise<PlatformSettings>;
  update(patch: Partial<Pick<PlatformSettings, "maintenanceMode" | "maintenanceMessage">>): Promise<PlatformSettings>;
}

/**
 * Superadmin-only account management for the dashboard itself — see the
 * /api/admins routes, which are the only callers and enforce the
 * superadmin check (this repository doesn't re-check role, same
 * "authorization lives at the route, not the repository" convention as
 * every other repository here).
 */
export interface AdminManagementRepository {
  list(): Promise<AdminAccountEntry[]>;

  /** Creates both the Supabase Auth user and its admin_profiles row — email_confirm is set so no confirmation email is needed, matching the "Add player" admin flow. */
  invite(input: { email: string; name: string; role: AdminRole; password: string }): Promise<AdminAccountEntry>;

  updateRole(userId: string, role: AdminRole): Promise<AdminAccountEntry>;

  /** Deletes the admin_profiles row only (revokes dashboard access) — the underlying Supabase Auth account is left intact, so this is reversible via a fresh `invite` at the same email if undone by mistake. */
  remove(userId: string): Promise<void>;
}

/**
 * Missions/achievements/daily-bonus: admin-owned catalog + server-verified
 * per-player progress/claiming. See src/lib/rewards/progress.ts for how
 * progress is computed (from round-history tables, never trusted from the
 * client) and supabase/schema.sql's mission_definitions doc comment for
 * why this replaced the original fully-client-driven design.
 */
export interface RewardsRepository {
  listMissions(): Promise<MissionDefinition[]>;
  createMission(input: NewMissionInput): Promise<MissionDefinition>;
  updateMission(id: string, patch: Partial<Omit<NewMissionInput, "id">> & { active?: boolean }): Promise<MissionDefinition>;
  deleteMission(id: string): Promise<void>;

  listAchievements(): Promise<AchievementDefinition[]>;
  createAchievement(input: NewAchievementInput): Promise<AchievementDefinition>;
  updateAchievement(
    id: string,
    patch: Partial<Omit<NewAchievementInput, "id">> & { active?: boolean },
  ): Promise<AchievementDefinition>;
  deleteAchievement(id: string): Promise<void>;

  getDailyBonusSettings(): Promise<DailyBonusSettings>;
  updateDailyBonusSettings(
    patch: Partial<Pick<DailyBonusSettings, "requiredRounds" | "rewardCoins" | "active">>,
  ): Promise<DailyBonusSettings>;

  /** Every active mission/achievement/the daily bonus, with this player's server-computed progress against each. */
  getProgress(params: { guestId: string; accessToken?: string }): Promise<RewardsProgress>;

  /**
   * Verifies eligibility server-side (recomputes progress, checks not
   * already claimed for the current period) and, if eligible, credits
   * slot_balance and records the claim. Throws a plain, client-safe Error
   * otherwise — "not eligible yet" and "already claimed" are both
   * legitimate outcomes here, not exceptional server failures, but still
   * surfaced as errors since there's nothing useful to return instead.
   */
  claim(params: {
    guestId: string;
    accessToken?: string;
    catalogType: RewardClaimType;
    catalogId: string;
  }): Promise<{ rewardCoins: number; newSlotBalance: number }>;
}
