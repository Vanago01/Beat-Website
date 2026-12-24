"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { BadgeCheck, MessageCircle, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { useAuth } from "@/components/providers/auth-provider";
import { deleteComment, postComment, type PostedComment } from "@/actions/comments";
import {
  COMMENT_MAX,
  COMMENT_PAGE,
  commentAuthorName,
  threadComments,
  type CommentAuthor,
  type PublicComment,
} from "@/lib/comments";
import { formatDateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useTimeZone } from "@/components/ui/local-time";

/** The site was updated while the page was open: its server actions changed. */
function handleStaleAction(err: unknown) {
  if (unstable_isUnrecognizedActionError(err)) {
    toast("The site was just updated", { description: "Loading the new version of this page." });
    window.setTimeout(() => window.location.reload(), 1500);
    return;
  }
  toast.error("The site couldn't be reached. Check your connection and try again.");
}

/** A text box with Post and (for replies) Cancel. Ctrl+Enter or ⌘+Enter posts. */
function Composer({
  beatId,
  parentId,
  label,
  placeholder,
  autoFocus,
  onPosted,
  onCancel,
}: {
  beatId: string;
  parentId?: string;
  label: string;
  placeholder: string;
  autoFocus?: boolean;
  onPosted: (comment: PostedComment) => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();
  const left = COMMENT_MAX - text.length;
  const ready = text.trim().length > 0;

  const submit = () => {
    if (!ready || pending) return;
    startTransition(async () => {
      try {
        const res = await postComment({ beatId, body: text, parentId });
        if (!res.ok) return void toast.error(res.error);
        setText("");
        onPosted(res.data);
      } catch (err) {
        handleStaleAction(err);
      }
    });
  };

  return (
    <div>
      <Textarea
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape" && onCancel) onCancel();
        }}
        maxLength={COMMENT_MAX}
        rows={parentId ? 2 : 3}
        autoFocus={autoFocus}
        className={parentId ? "min-h-20" : "min-h-24"}
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className={cn("text-xs tabular-nums", left < 50 ? "text-warning" : "text-ink-400")} aria-live="polite">
          {left < 200 ? `${left} characters left` : ""}
        </p>
        <div className="flex gap-2">
          {onCancel && (
            <Button variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
              Cancel
            </Button>
          )}
          <Button size="sm" onClick={submit} loading={pending} disabled={!ready}>
            {parentId ? "Reply" : "Post comment"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** One comment or reply: who, when, what, and Reply / Delete. */
function CommentItem({
  c,
  isReply,
  threadAuthorId,
  producerId,
  highlighted,
  canReply,
  canDelete,
  deleting,
  onReply,
  onDelete,
}: {
  c: PublicComment;
  isReply: boolean;
  threadAuthorId: string;
  producerId: string;
  highlighted: boolean;
  canReply: boolean;
  canDelete: boolean;
  deleting: boolean;
  onReply: () => void;
  onDelete: () => void;
}) {
  // The full date and time on hover, on the viewer's own clock.
  const zone = useTimeZone();
  const name = commentAuthorName(c.author);
  // "@name" in front of a reply that answers someone other than the thread's first comment.
  const mention = isReply && c.reply_to && c.reply_to_user_id !== threadAuthorId && c.reply_to_user_id !== c.user_id ? c.reply_to.username : null;
  const profileHref = c.author ? `/producers/${c.author.username}` : null;

  return (
    <article
      id={`comment-${c.id}`}
      className={cn(
        "flex scroll-mt-28 gap-3 rounded-xl transition-colors duration-700",
        highlighted && "bg-accent/[0.08] ring-1 ring-accent/30 -m-2 p-2",
      )}
    >
      {profileHref ? (
        <Link href={profileHref} className="shrink-0" tabIndex={-1} aria-hidden>
          <Avatar path={c.author?.avatar_path} name={name} size={isReply ? 28 : 36} />
        </Link>
      ) : (
        <Avatar path={null} name={name} size={isReply ? 28 : 36} className="shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          {profileHref ? (
            <Link href={profileHref} className="inline-flex items-center gap-1 font-semibold text-ink-50 hover:underline">
              {name}
              {c.author?.is_verified && <BadgeCheck className="h-3.5 w-3.5 text-accent-400" aria-label="Verified" />}
            </Link>
          ) : (
            <span className="font-semibold text-ink-50">{name}</span>
          )}
          {c.user_id === producerId && (
            <span className="rounded-full border border-white/10 bg-white/[0.06] px-2 py-px text-[10.5px] font-medium text-ink-200">Producer</span>
          )}
          <time dateTime={c.created_at} title={zone ? formatDateTime(c.created_at, zone) : undefined} className="text-xs text-ink-400" suppressHydrationWarning>
            {timeAgo(c.created_at)}
          </time>
        </p>
        <p className={cn("mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-200 [overflow-wrap:anywhere]", !mention && /^[“"‘]/.test(c.body) && "hang-quote")}>
          {mention && (
            <>
              <Link href={`/producers/${mention}`} className="font-medium text-accent-300 hover:underline">
                @{mention}
              </Link>{" "}
            </>
          )}
          {c.body}
        </p>
        {(canReply || canDelete) && (
          <div className="mt-1.5 flex items-center gap-1 text-xs">
            {canReply && (
              <button type="button" onClick={onReply} className="rounded-md px-1.5 py-1 font-medium text-ink-400 transition hover:bg-white/[0.06] hover:text-ink-100 -ml-1.5">
                Reply
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-ink-400 transition hover:bg-danger/10 hover:text-danger disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" /> Delete
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

/** Comments under a beat: anyone signed in can comment and reply. */
export function CommentsSection({
  beatId,
  slug,
  producerId,
  initial,
  total,
}: {
  beatId: string;
  slug: string;
  producerId: string;
  initial: PublicComment[];
  total: number;
}) {
  const { user, profile, loading, isAdmin } = useAuth();
  const [comments, setComments] = useState(initial);
  const [count, setCount] = useState(total);
  const [shown, setShown] = useState(COMMENT_PAGE);
  const [replying, setReplying] = useState<{ threadId: string; to: PublicComment } | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();
  const highlightTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setComments(initial);
    setCount(total);
  }, [initial, total]);

  const threads = useMemo(() => threadComments(comments), [comments]);

  const me: CommentAuthor | null = profile
    ? {
        username: profile.username,
        display_name: profile.display_name,
        producer_name: profile.producer_name,
        avatar_path: profile.avatar_path,
        is_verified: profile.is_verified,
      }
    : null;

  /** Shows and highlights the comment a link points to (#comment-…), e.g. from a notification. */
  const focusHash = useCallback(() => {
    const id = window.location.hash.match(/^#comment-([0-9a-f-]{36})$/i)?.[1];
    if (!id) return;
    const index = threads.findIndex((t) => t.comment.id === id || t.replies.some((r) => r.id === id));
    if (index < 0) return;
    setShown((s) => Math.max(s, index + 1));
    setHighlight(id);
    window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlight(null), 4000);
    window.requestAnimationFrame(() => document.getElementById(`comment-${id}`)?.scrollIntoView({ block: "center" }));
  }, [threads]);

  useEffect(() => {
    focusHash();
    window.addEventListener("hashchange", focusHash);
    return () => window.removeEventListener("hashchange", focusHash);
    // Only when the page opens or the link changes, not every time a comment is added.
  }, []);

  useEffect(() => () => window.clearTimeout(highlightTimer.current), []);

  const added = (posted: PostedComment, replyTo?: PublicComment) => {
    const entry: PublicComment = {
      ...posted,
      author: me,
      reply_to: replyTo?.author ? { username: replyTo.author.username } : null,
    };
    setComments((prev) => [entry, ...prev.filter((c) => c.id !== entry.id)]);
    setCount((n) => n + 1);
    if (replyTo) {
      setReplying(null);
      toast.success("Reply posted");
    } else {
      toast.success("Comment posted");
    }
  };

  const remove = (c: PublicComment) => {
    const replies = c.parent_id ? 0 : comments.filter((r) => r.parent_id === c.id).length;
    if (!window.confirm(replies ? `Delete this comment and the ${replies === 1 ? "reply" : `${replies} replies`} under it?` : "Delete this comment?")) return;
    startDelete(async () => {
      try {
        const res = await deleteComment(c.id, beatId);
        if (!res.ok) return void toast.error(res.error);
        setComments((prev) => prev.filter((x) => x.id !== c.id && x.parent_id !== c.id));
        setCount((n) => Math.max(0, n - 1 - replies));
        if (replying && (replying.to.id === c.id || replying.threadId === c.id)) setReplying(null);
        toast.success("Comment deleted");
      } catch (err) {
        handleStaleAction(err);
      }
    });
  };

  const canDelete = (c: PublicComment) => !!user && (c.user_id === user.id || producerId === user.id || isAdmin);
  const loginHref = `/login?next=${encodeURIComponent(`/beats/${slug}#comments`)}`;

  return (
    <section id="comments" className="scroll-mt-28">
      <div className="mb-6 flex items-baseline gap-2">
        <h2 className="font-display text-2xl font-bold tracking-tight">Comments</h2>
        {count > 0 && <span className="text-sm tabular-nums text-ink-400">{count}</span>}
      </div>

      {loading ? null : user ? (
        <div className="glass mb-6 flex gap-3 rounded-3xl p-4 sm:p-5">
          <Avatar path={me?.avatar_path} name={commentAuthorName(me)} size={36} className="mt-0.5 hidden shrink-0 sm:block" />
          <div className="min-w-0 flex-1">
            <Composer beatId={beatId} label="Write a comment" placeholder="Say what you think of this beat" onPosted={(p) => added(p)} />
          </div>
        </div>
      ) : (
        <div className="glass mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
          <p className="text-sm text-ink-300">Sign in to comment on this beat.</p>
          <Link href={loginHref} className={buttonVariants({ size: "sm" })}>
            Sign in
          </Link>
        </div>
      )}

      {threads.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-white/[0.08] px-5 py-6 text-sm text-ink-400">
          <MessageCircle className="h-4 w-4 shrink-0" />
          No comments yet. Be the first to say what you think.
        </div>
      ) : (
        <ul className="space-y-3">
          {threads.slice(0, shown).map(({ comment, replies }) => (
            <li key={comment.id} className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 sm:p-5">
              <CommentItem
                c={comment}
                isReply={false}
                threadAuthorId={comment.user_id}
                producerId={producerId}
                highlighted={highlight === comment.id}
                canReply={!!user}
                canDelete={canDelete(comment)}
                deleting={deleting}
                onReply={() => setReplying({ threadId: comment.id, to: comment })}
                onDelete={() => remove(comment)}
              />
              {(replies.length > 0 || replying?.threadId === comment.id) && (
                <div className="mt-4 space-y-4 border-l border-white/[0.08] pl-4 sm:ml-[18px] sm:pl-6">
                  {replies.map((r) => (
                    <CommentItem
                      key={r.id}
                      c={r}
                      isReply
                      threadAuthorId={comment.user_id}
                      producerId={producerId}
                      highlighted={highlight === r.id}
                      canReply={!!user}
                      canDelete={canDelete(r)}
                      deleting={deleting}
                      onReply={() => setReplying({ threadId: comment.id, to: r })}
                      onDelete={() => remove(r)}
                    />
                  ))}
                  {replying?.threadId === comment.id && (
                    <div>
                      <p className="mb-2 flex items-center gap-1.5 text-xs text-ink-400">
                        Replying to <span className="font-medium text-ink-200">{commentAuthorName(replying.to.author)}</span>
                        <button type="button" onClick={() => setReplying(null)} className="rounded p-0.5 hover:bg-white/[0.06] hover:text-ink-100" aria-label="Cancel reply">
                          <X className="h-3 w-3" />
                        </button>
                      </p>
                      <Composer
                        key={replying.to.id}
                        beatId={beatId}
                        parentId={replying.to.id}
                        label={`Reply to ${commentAuthorName(replying.to.author)}`}
                        placeholder="Write a reply"
                        autoFocus
                        onPosted={(p) => added(p, replying.to)}
                        onCancel={() => setReplying(null)}
                      />
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {threads.length > shown && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" size="sm" onClick={() => setShown((s) => s + COMMENT_PAGE)}>
            Show more comments
          </Button>
        </div>
      )}
    </section>
  );
}
