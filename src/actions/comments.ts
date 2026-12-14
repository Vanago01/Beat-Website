"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { COMMENT_MAX } from "@/lib/comments";
import type { ActionResult } from "@/lib/types";

const commentSchema = z.object({
  beatId: z.uuid(),
  body: z
    .string()
    .trim()
    .min(1, "Write something first.")
    .max(COMMENT_MAX, `A comment can be up to ${COMMENT_MAX} characters.`),
  parentId: z.uuid().nullish(),
});

export interface PostedComment {
  id: string;
  parent_id: string | null;
  reply_to_user_id: string | null;
  body: string;
  created_at: string;
  user_id: string;
}

/** Posts a comment under a beat, or a reply to a comment. */
export async function postComment(input: z.input<typeof commentSchema>): Promise<ActionResult<PostedComment>> {
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your comment and try again." };
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { ok: false, error: "Please sign in to comment." };

  const { beatId, body, parentId } = parsed.data;
  const { data, error } = await supabase
    .from("beat_comments")
    .insert({ beat_id: beatId, body, parent_id: parentId ?? null })
    .select("id, parent_id, reply_to_user_id, body, created_at, user_id")
    .single();

  if (error) {
    // The database's own checks: too fast, posted twice, blocked, reply to a deleted comment.
    if (error.code === "P0001") return { ok: false, error: error.message };
    if (error.code === "42501" || /row-level security/i.test(error.message)) {
      return { ok: false, error: "You can only comment on beats that are live." };
    }
    console.error("postComment", error);
    return { ok: false, error: "Your comment couldn't be posted. Please try again." };
  }
  updateTag(`comments:${beatId}`);
  return { ok: true, data };
}

/** Deletes a comment (and the replies under it). Allowed for its writer, the beat's producer and admins. */
export async function deleteComment(commentId: string, beatId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(commentId).success || !z.uuid().safeParse(beatId).success) {
    return { ok: false, error: "That comment wasn't found." };
  }
  const supabase = await createSupabaseServerClient();
  const { error, count } = await supabase.from("beat_comments").delete({ count: "exact" }).eq("id", commentId);
  if (error) {
    console.error("deleteComment", error);
    return { ok: false, error: "The comment couldn't be deleted. Please try again." };
  }
  if (!count) return { ok: false, error: "This comment was already deleted, or you can't delete it." };
  updateTag(`comments:${beatId}`);
  return { ok: true };
}
