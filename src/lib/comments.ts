/** Comments under beats (database update 27). */

/** The longest comment, in characters. */
export const COMMENT_MAX = 1000;

/** The newest comments loaded with a beat page. */
export const COMMENT_LIMIT = 300;

/** Threads shown before "Show more comments". */
export const COMMENT_PAGE = 10;

export interface CommentAuthor {
  username: string;
  display_name: string | null;
  producer_name: string | null;
  avatar_path: string | null;
  is_verified: boolean;
}

export interface PublicComment {
  id: string;
  /** The thread it's in (none for a comment that starts one). */
  parent_id: string | null;
  /** Who it answers: the writer of the comment or reply it's a reply to. */
  reply_to_user_id: string | null;
  body: string;
  created_at: string;
  user_id: string;
  author: CommentAuthor | null;
  reply_to: { username: string } | null;
}

export interface CommentThread {
  comment: PublicComment;
  /** Oldest first, like a conversation. */
  replies: PublicComment[];
}

/** The name shown for a person: their producer name, display name, or username. */
export const commentAuthorName = (a: CommentAuthor | null) =>
  a?.producer_name?.trim() || a?.display_name?.trim() || a?.username || "Someone";

/** Newest threads first, each with its replies oldest first. Replies whose thread wasn't loaded are left out. */
export function threadComments(comments: PublicComment[]): CommentThread[] {
  const threads = new Map<string, CommentThread>();
  const newestFirst = [...comments].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const c of newestFirst) if (!c.parent_id) threads.set(c.id, { comment: c, replies: [] });
  for (const c of [...newestFirst].reverse()) if (c.parent_id) threads.get(c.parent_id)?.replies.push(c);
  return [...threads.values()];
}
