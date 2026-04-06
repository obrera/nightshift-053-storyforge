import { z } from "zod";

export const registerInputSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128)
});

export const loginInputSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128)
});

export const roomCreateSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(1200),
  genre: z.string().trim().min(2).max(60)
});

export const joinRoomSchema = z.object({
  inviteCode: z.string().trim().min(6).max(24)
});

export const storyCardInputSchema = z.object({
  title: z.string().trim().min(3).max(140),
  premise: z.string().trim().min(10).max(4000)
});

export const storyCardStatusSchema = z.object({
  status: z.enum(["idea", "drafting", "review", "done"])
});

export const cardCommentInputSchema = z.object({
  message: z.string().trim().min(2).max(1200)
});

export const promptSuggestionSchema = z.object({
  query: z.string().trim().min(2).max(80)
});
