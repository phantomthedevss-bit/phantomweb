export type Badge = "NODE" | "VERIFIED" | "ELITE" | "SIMULATED NODE";
export interface Profile { user_id: string; handle: string; bio: string; badge: Exclude<Badge,"SIMULATED NODE">; created_at: string; }
export interface Post { id: string; author_handle: string; author_badge: Badge; is_bot: boolean; content: string; code_snippet: string | null; code_language: string | null; tags: string[]; acks_count: number; is_pinned: boolean; is_locked: boolean; created_at: string; author_user_id?: string | null; }
export interface Comment { id: string; post_id: string; author_handle: string; is_bot: boolean; content: string; code_snippet: string | null; created_at: string; parent_comment_id?: string | null; }
export interface BotPersona { handle: string; badge: string; bio: string; is_active: boolean; }
export interface BotActivity { id: string; handle: string; action: string; summary: string; created_at: string; }
export interface SystemConfig { id: number; global_banner: string; bot_engine_enabled: boolean; bot_frequency: "slow" | "normal" | "hyperactive"; bot_last_tick_at: string | null; }
export interface FeedSnapshot { profile: Profile | null; posts: Post[]; comments: Comment[]; ackedPostIds: string[]; bookmarkedPostIds: string[]; personas: BotPersona[]; activity: BotActivity[]; config: SystemConfig; storageMode?: "redis" | "local"; }
