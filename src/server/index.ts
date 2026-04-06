import { serve } from "@hono/node-server";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { readFile } from "node:fs/promises";
import fs from "node:fs";
import path from "node:path";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import type { Context } from "hono";
import { ZodError } from "zod";

import { getSessionCookieName, hashPassword, verifyPassword } from "./auth.js";
import {
  closeDatabase,
  createCardComment,
  createRoom,
  createSession,
  createStoryCard,
  createUser,
  deleteSession,
  findUserAuthRecordByEmail,
  getDashboard,
  getRoomDetail,
  getSessionUser,
  joinRoomByInvite,
  updateStoryCardStatus
} from "./db.js";
import {
  cardCommentInputSchema,
  joinRoomSchema,
  loginInputSchema,
  promptSuggestionSchema,
  registerInputSchema,
  roomCreateSchema,
  storyCardInputSchema,
  storyCardStatusSchema
} from "./schema.js";
import { seedDatabase } from "./seed.js";

import type { ApiError, AuthPayload, AuthUser, PromptSuggestion, PromptSuggestionResponse } from "../shared/types.js";

type AppEnv = {
  Variables: {
    authUser: AuthUser | null;
    sessionToken: string | null;
  };
};

const app = new Hono<AppEnv>();
const distDir = path.resolve(process.cwd(), "dist/client");

app.use("*", logger());
app.use("/api/*", async (c, next) => {
  const token = getCookie(c, getSessionCookieName()) ?? null;
  const user = token ? getSessionUser(token) : null;
  c.set("authUser", user);
  c.set("sessionToken", token);
  await next();
});

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return error.getResponse();
  }

  if (error instanceof ZodError) {
    const payload: ApiError = { error: error.issues[0]?.message ?? "Invalid request." };
    return c.json(payload, 400);
  }

  const message = error instanceof Error ? error.message : "Internal server error.";
  return c.json({ error: message } satisfies ApiError, 500);
});

app.get("/api/health", (c) => c.json({ ok: true, service: "StoryForge" }));

app.get("/api/auth/session", (c) => {
  return c.json({ user: c.get("authUser") } satisfies AuthPayload);
});

app.post("/api/auth/register", async (c) => {
  const input = registerInputSchema.parse(await c.req.json());
  if (findUserAuthRecordByEmail(input.email)) {
    return c.json({ error: "Email already registered." } satisfies ApiError, 409);
  }
  const user = createUser({
    displayName: input.displayName,
    email: input.email,
    passwordHash: hashPassword(input.password)
  });
  setSessionCookie(c, createSession(user.id));
  return c.json({ user } satisfies AuthPayload, 201);
});

app.post("/api/auth/login", async (c) => {
  const input = loginInputSchema.parse(await c.req.json());
  const user = findUserAuthRecordByEmail(input.email);
  if (!user || !verifyPassword(input.password, user.password_hash)) {
    return c.json({ error: "Invalid email or password." } satisfies ApiError, 401);
  }
  setSessionCookie(c, createSession(user.id));
  return c.json({
    user: {
      id: user.id,
      displayName: user.display_name,
      email: user.email,
      joinedAt: user.created_at
    }
  } satisfies AuthPayload);
});

app.post("/api/auth/logout", (c) => {
  const token = c.get("sessionToken");
  if (token) {
    deleteSession(token);
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

app.post("/api/seed", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  return c.json(seedDatabase(Boolean((body as { force?: unknown }).force)));
});

app.get("/api/dashboard", (c) => {
  const user = requireAuth(c);
  return c.json(getDashboard(user.id));
});

app.get("/api/rooms/:id", (c) => {
  const user = requireAuth(c);
  const room = getRoomDetail(Number(c.req.param("id")), user.id);
  return room ? c.json(room) : c.json({ error: "Room not found." } satisfies ApiError, 404);
});

app.post("/api/rooms", async (c) => {
  const user = requireAuth(c);
  const input = roomCreateSchema.parse(await c.req.json());
  return c.json(createRoom(user.id, input), 201);
});

app.post("/api/rooms/join", async (c) => {
  const user = requireAuth(c);
  const input = joinRoomSchema.parse(await c.req.json());
  try {
    return c.json(joinRoomByInvite(user.id, input.inviteCode), 201);
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "Unable to join room." } satisfies ApiError, 404);
  }
});

app.post("/api/rooms/:id/cards", async (c) => {
  const user = requireAuth(c);
  const input = storyCardInputSchema.parse(await c.req.json());
  try {
    return c.json(createStoryCard(Number(c.req.param("id")), user.id, input), 201);
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "Unable to create card." } satisfies ApiError, 404);
  }
});

app.put("/api/rooms/:roomId/cards/:cardId/status", async (c) => {
  const user = requireAuth(c);
  const input = storyCardStatusSchema.parse(await c.req.json());
  try {
    return c.json(updateStoryCardStatus(Number(c.req.param("roomId")), Number(c.req.param("cardId")), user.id, input.status));
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "Unable to update card." } satisfies ApiError, 404);
  }
});

app.post("/api/rooms/:roomId/cards/:cardId/comments", async (c) => {
  const user = requireAuth(c);
  const input = cardCommentInputSchema.parse(await c.req.json());
  try {
    return c.json(createCardComment(Number(c.req.param("roomId")), Number(c.req.param("cardId")), user.id, input.message), 201);
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "Unable to add comment." } satisfies ApiError, 404);
  }
});

app.get("/api/prompts/suggestions", async (c) => {
  requireAuth(c);
  const input = promptSuggestionSchema.parse({ query: c.req.query("query") ?? "" });
  const response = await fetchPromptSuggestions(input.query);
  return c.json(response);
});

app.get("*", async (c) => {
  const requestPath = c.req.path === "/" ? "/index.html" : c.req.path;
  const filePath = path.join(distDir, requestPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const content = await readFile(filePath);
    if (filePath.endsWith(".html")) c.header("Content-Type", "text/html; charset=utf-8");
    if (filePath.endsWith(".js")) c.header("Content-Type", "application/javascript; charset=utf-8");
    if (filePath.endsWith(".css")) c.header("Content-Type", "text/css; charset=utf-8");
    return c.body(content);
  }

  const indexHtml = await readFile(path.join(distDir, "index.html"), "utf8");
  return c.html(indexHtml);
});

const port = Number(process.env.PORT ?? 3000);

seedDatabase(false);

const server = serve({ fetch: app.fetch, port });
console.log(`StoryForge listening on http://localhost:${port}`);

const shutdown = (signal: string) => {
  console.log(`Received ${signal}, shutting down StoryForge.`);
  closeDatabase();
  server.close();
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

function requireAuth(c: Context<AppEnv>) {
  const user = c.get("authUser");
  if (!user) {
    throw new HTTPException(401, { message: "Authentication required." });
  }
  return user;
}

function setSessionCookie(c: Context<AppEnv>, token: string) {
  setCookie(c, getSessionCookieName(), token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 30 * 24 * 60 * 60
  });
}

function clearSessionCookie(c: Context<AppEnv>) {
  deleteCookie(c, getSessionCookieName(), { path: "/" });
}

async function fetchPromptSuggestions(query: string): Promise<PromptSuggestionResponse> {
  const encoded = encodeURIComponent(query);
  const urls = [
    { source: "meaning" as const, url: `https://api.datamuse.com/words?ml=${encoded}&max=6` },
    { source: "trigger" as const, url: `https://api.datamuse.com/words?rel_trg=${encoded}&max=6` },
    { source: "adjective" as const, url: `https://api.datamuse.com/words?rel_jjb=${encoded}&max=6` }
  ];

  const settled = await Promise.allSettled(
    urls.map(async (entry) => {
      const response = await fetch(entry.url, { headers: { Accept: "application/json" } });
      if (!response.ok) {
        throw new Error(`Datamuse returned ${response.status}`);
      }
      const words = (await response.json()) as Array<{ word: string; score: number }>;
      return words.map((word) => ({
        word: word.word,
        score: word.score,
        source: entry.source
      })) satisfies PromptSuggestion[];
    })
  );

  const suggestions = new Map<string, PromptSuggestion>();
  for (const result of settled) {
    if (result.status !== "fulfilled") {
      continue;
    }
    for (const suggestion of result.value) {
      if (!suggestions.has(suggestion.word)) {
        suggestions.set(suggestion.word, suggestion);
      }
    }
  }

  return {
    query,
    suggestions: Array.from(suggestions.values()).slice(0, 12)
  };
}
