import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

import type {
  AuthUser,
  CardComment,
  CardStatus,
  DashboardPayload,
  MemberRole,
  RoomCreateInput,
  RoomDetail,
  RoomMember,
  RoomSummary,
  StoryCard,
  StoryCardInput,
  UserSummary
} from "../shared/types.js";

const dataDir = path.resolve(process.cwd(), "data");
const dbPath = path.join(dataDir, "app.db");

fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    genre TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE,
    owner_user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(owner_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS room_members (
    room_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    joined_at TEXT NOT NULL,
    PRIMARY KEY(room_id, user_id),
    FOREIGN KEY(room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS story_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    premise TEXT NOT NULL,
    status TEXT NOT NULL,
    position INTEGER NOT NULL,
    created_by_user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY(created_by_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS card_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(card_id) REFERENCES story_cards(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

type UserRow = {
  id: number;
  display_name: string;
  email: string;
  password_hash: string;
  created_at: string;
};

type SessionRow = {
  token: string;
  expires_at: string;
  id: number;
  user_id: number;
  display_name: string;
  email: string;
  created_at: string;
};

type RoomSummaryRow = {
  id: number;
  name: string;
  description: string;
  genre: string;
  invite_code: string;
  updated_at: string;
  role: MemberRole;
  member_count: number;
  card_count: number;
};

type RoomMemberRow = {
  id: number;
  display_name: string;
  email: string;
  role: MemberRole;
  joined_at: string;
};

type CardRow = {
  id: number;
  room_id: number;
  title: string;
  premise: string;
  status: CardStatus;
  position: number;
  created_at: string;
  updated_at: string;
  created_by_user_id: number;
  created_by_display_name: string;
  created_by_email: string;
};

type CommentRow = {
  id: number;
  card_id: number;
  message: string;
  created_at: string;
  user_id: number;
  display_name: string;
  email: string;
};

const userByEmailStatement = db.prepare<[string], UserRow>(
  "SELECT id, display_name, email, password_hash, created_at FROM users WHERE lower(email) = lower(?)"
);
const userByIdStatement = db.prepare<[number], UserRow>(
  "SELECT id, display_name, email, password_hash, created_at FROM users WHERE id = ?"
);
const createUserStatement = db.prepare<[string, string, string, string]>(
  "INSERT INTO users (display_name, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
);

const createSessionStatement = db.prepare<[number, string, string, string]>(
  "INSERT INTO sessions (user_id, token, created_at, expires_at) VALUES (?, ?, ?, ?)"
);
const sessionByTokenStatement = db.prepare<[string], SessionRow>(`
  SELECT s.id, s.user_id, s.token, s.expires_at, u.display_name, u.email, u.created_at
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.token = ?
`);
const deleteSessionStatement = db.prepare<[string]>("DELETE FROM sessions WHERE token = ?");
const pruneSessionsStatement = db.prepare<[string]>("DELETE FROM sessions WHERE expires_at <= ?");

const createRoomStatement = db.prepare<[string, string, string, string, number, string, string]>(`
  INSERT INTO rooms (name, description, genre, invite_code, owner_user_id, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);
const createRoomMemberStatement = db.prepare<[number, number, MemberRole, string]>(`
  INSERT OR IGNORE INTO room_members (room_id, user_id, role, joined_at)
  VALUES (?, ?, ?, ?)
`);
const roomIdByInviteStatement = db.prepare<[string], { id: number }>("SELECT id FROM rooms WHERE invite_code = ?");
const roomMembershipStatement = db.prepare<[number, number], { role: MemberRole }>(
  "SELECT role FROM room_members WHERE room_id = ? AND user_id = ?"
);

const roomSummariesByUserStatement = db.prepare<[number], RoomSummaryRow>(`
  SELECT
    r.id,
    r.name,
    r.description,
    r.genre,
    r.invite_code,
    r.updated_at,
    rm.role,
    (SELECT COUNT(*) FROM room_members members WHERE members.room_id = r.id) AS member_count,
    (SELECT COUNT(*) FROM story_cards cards WHERE cards.room_id = r.id) AS card_count
  FROM rooms r
  JOIN room_members rm ON rm.room_id = r.id
  WHERE rm.user_id = ?
  ORDER BY r.updated_at DESC, r.id DESC
`);

const roomSummaryByIdStatement = db.prepare<[number, number], RoomSummaryRow>(`
  SELECT
    r.id,
    r.name,
    r.description,
    r.genre,
    r.invite_code,
    r.updated_at,
    rm.role,
    (SELECT COUNT(*) FROM room_members members WHERE members.room_id = r.id) AS member_count,
    (SELECT COUNT(*) FROM story_cards cards WHERE cards.room_id = r.id) AS card_count
  FROM rooms r
  JOIN room_members rm ON rm.room_id = r.id AND rm.user_id = ?
  WHERE r.id = ?
`);

const roomMembersStatement = db.prepare<[number], RoomMemberRow>(`
  SELECT u.id, u.display_name, u.email, rm.role, rm.joined_at
  FROM room_members rm
  JOIN users u ON u.id = rm.user_id
  WHERE rm.room_id = ?
  ORDER BY CASE rm.role WHEN 'owner' THEN 0 ELSE 1 END, u.display_name COLLATE NOCASE ASC
`);

const cardsByRoomStatement = db.prepare<[number], CardRow>(`
  SELECT
    sc.id,
    sc.room_id,
    sc.title,
    sc.premise,
    sc.status,
    sc.position,
    sc.created_at,
    sc.updated_at,
    sc.created_by_user_id,
    u.display_name AS created_by_display_name,
    u.email AS created_by_email
  FROM story_cards sc
  JOIN users u ON u.id = sc.created_by_user_id
  WHERE sc.room_id = ?
  ORDER BY
    CASE sc.status
      WHEN 'idea' THEN 1
      WHEN 'drafting' THEN 2
      WHEN 'review' THEN 3
      ELSE 4
    END,
    sc.position ASC,
    sc.updated_at DESC
`);

const cardByIdStatement = db.prepare<[number], { id: number; room_id: number }>(
  "SELECT id, room_id FROM story_cards WHERE id = ?"
);
const commentsByCardStatement = db.prepare<[number], CommentRow>(`
  SELECT cc.id, cc.card_id, cc.message, cc.created_at, u.id AS user_id, u.display_name, u.email
  FROM card_comments cc
  JOIN users u ON u.id = cc.user_id
  WHERE cc.card_id = ?
  ORDER BY cc.created_at DESC, cc.id DESC
`);

const nextCardPositionStatement = db.prepare<[number], { position: number }>(
  "SELECT COALESCE(MAX(position), 0) + 1 AS position FROM story_cards WHERE room_id = ?"
);
const createCardStatement = db.prepare<[number, string, string, CardStatus, number, number, string, string]>(`
  INSERT INTO story_cards (room_id, title, premise, status, position, created_by_user_id, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const updateCardStatusStatement = db.prepare<[CardStatus, string, number]>(
  "UPDATE story_cards SET status = ?, updated_at = ? WHERE id = ?"
);
const createCommentStatement = db.prepare<[number, number, string, string]>(
  "INSERT INTO card_comments (card_id, user_id, message, created_at) VALUES (?, ?, ?, ?)"
);
const touchRoomStatement = db.prepare<[string, number]>("UPDATE rooms SET updated_at = ? WHERE id = ?");

const roomCountStatement = db.prepare<[], { count: number }>("SELECT COUNT(*) AS count FROM rooms");

function nowIso() {
  return new Date().toISOString();
}

function makeInviteCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

function makeSessionToken() {
  return crypto.randomBytes(32).toString("hex");
}

function userSummaryFromRow(row: { id: number; display_name: string; email: string }): UserSummary {
  return {
    id: row.id,
    displayName: row.display_name,
    email: row.email
  };
}

function authUserFromRow(row: UserRow): AuthUser {
  return {
    ...userSummaryFromRow(row),
    joinedAt: row.created_at
  };
}

function roomSummaryFromRow(row: RoomSummaryRow): RoomSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    genre: row.genre,
    inviteCode: row.invite_code,
    memberCount: row.member_count,
    cardCount: row.card_count,
    updatedAt: row.updated_at,
    role: row.role
  };
}

function roomMemberFromRow(row: RoomMemberRow): RoomMember {
  return {
    id: row.id,
    displayName: row.display_name,
    email: row.email,
    role: row.role,
    joinedAt: row.joined_at
  };
}

function commentFromRow(row: CommentRow): CardComment {
  return {
    id: row.id,
    cardId: row.card_id,
    author: {
      id: row.user_id,
      displayName: row.display_name,
      email: row.email
    },
    message: row.message,
    createdAt: row.created_at
  };
}

function cardFromRow(row: CardRow): StoryCard {
  return {
    id: row.id,
    roomId: row.room_id,
    title: row.title,
    premise: row.premise,
    status: row.status,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: {
      id: row.created_by_user_id,
      displayName: row.created_by_display_name,
      email: row.created_by_email
    },
    comments: commentsByCardStatement.all(row.id).map(commentFromRow)
  };
}

function requireUser(userId: number): UserRow {
  const user = userByIdStatement.get(userId);
  if (!user) {
    throw new Error("User not found.");
  }
  return user;
}

function requireRoomMembership(roomId: number, userId: number) {
  const membership = roomMembershipStatement.get(roomId, userId);
  if (!membership) {
    throw new Error("Room not found.");
  }
  return membership;
}

export function closeDatabase() {
  db.close();
}

export function findUserAuthRecordByEmail(email: string): UserRow | null {
  return userByEmailStatement.get(email.toLowerCase()) ?? null;
}

export function createUser(input: { displayName: string; email: string; passwordHash: string }): AuthUser {
  const createdAt = nowIso();
  const email = input.email.trim().toLowerCase();
  const info = createUserStatement.run(input.displayName.trim(), email, input.passwordHash, createdAt);
  return authUserFromRow(requireUser(Number(info.lastInsertRowid)));
}

export function createSession(userId: number): string {
  pruneSessionsStatement.run(nowIso());
  const token = makeSessionToken();
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  createSessionStatement.run(userId, token, createdAt, expiresAt);
  return token;
}

export function getSessionUser(token: string): AuthUser | null {
  pruneSessionsStatement.run(nowIso());
  const session = sessionByTokenStatement.get(token);
  if (!session) {
    return null;
  }
  if (session.expires_at <= nowIso()) {
    deleteSessionStatement.run(token);
    return null;
  }
  return {
    id: session.user_id,
    displayName: session.display_name,
    email: session.email,
    joinedAt: session.created_at
  };
}

export function deleteSession(token: string) {
  deleteSessionStatement.run(token);
}

export function getDashboard(userId: number): DashboardPayload {
  const user = requireUser(userId);
  return {
    user: authUserFromRow(user),
    rooms: roomSummariesByUserStatement.all(userId).map(roomSummaryFromRow)
  };
}

export function getRoomDetail(roomId: number, userId: number): RoomDetail | null {
  requireRoomMembership(roomId, userId);
  const summary = roomSummaryByIdStatement.get(userId, roomId);
  if (!summary) {
    return null;
  }
  return {
    ...roomSummaryFromRow(summary),
    members: roomMembersStatement.all(roomId).map(roomMemberFromRow),
    cards: cardsByRoomStatement.all(roomId).map(cardFromRow)
  };
}

export function createRoom(userId: number, input: RoomCreateInput): RoomDetail {
  const timestamp = nowIso();
  let inviteCode = makeInviteCode();
  while (roomIdByInviteStatement.get(inviteCode)) {
    inviteCode = makeInviteCode();
  }

  const tx = db.transaction(() => {
    const roomInfo = createRoomStatement.run(
      input.name.trim(),
      input.description.trim(),
      input.genre.trim(),
      inviteCode,
      userId,
      timestamp,
      timestamp
    );
    const roomId = Number(roomInfo.lastInsertRowid);
    createRoomMemberStatement.run(roomId, userId, "owner", timestamp);
    return roomId;
  });

  const roomId = tx();
  const detail = getRoomDetail(roomId, userId);
  if (!detail) {
    throw new Error("Failed to create room.");
  }
  return detail;
}

export function joinRoomByInvite(userId: number, inviteCode: string): RoomDetail {
  const room = roomIdByInviteStatement.get(inviteCode.trim().toUpperCase());
  if (!room) {
    throw new Error("Invite code not found.");
  }

  const timestamp = nowIso();
  createRoomMemberStatement.run(room.id, userId, "member", timestamp);
  touchRoomStatement.run(timestamp, room.id);
  const detail = getRoomDetail(room.id, userId);
  if (!detail) {
    throw new Error("Unable to join room.");
  }
  return detail;
}

export function createStoryCard(roomId: number, userId: number, input: StoryCardInput): StoryCard {
  requireRoomMembership(roomId, userId);
  const timestamp = nowIso();
  const position = nextCardPositionStatement.get(roomId)?.position ?? 1;
  const info = createCardStatement.run(
    roomId,
    input.title.trim(),
    input.premise.trim(),
    "idea",
    position,
    userId,
    timestamp,
    timestamp
  );
  touchRoomStatement.run(timestamp, roomId);
  const detail = getRoomDetail(roomId, userId);
  const cardId = Number(info.lastInsertRowid);
  const card = detail?.cards.find((entry) => entry.id === cardId);
  if (!card) {
    throw new Error("Failed to create card.");
  }
  return card;
}

export function updateStoryCardStatus(roomId: number, cardId: number, userId: number, status: CardStatus): StoryCard {
  requireRoomMembership(roomId, userId);
  const card = cardByIdStatement.get(cardId);
  if (!card || card.room_id !== roomId) {
    throw new Error("Card not found.");
  }
  const timestamp = nowIso();
  updateCardStatusStatement.run(status, timestamp, cardId);
  touchRoomStatement.run(timestamp, roomId);
  const detail = getRoomDetail(roomId, userId);
  const updated = detail?.cards.find((entry) => entry.id === cardId);
  if (!updated) {
    throw new Error("Failed to update card.");
  }
  return updated;
}

export function createCardComment(roomId: number, cardId: number, userId: number, message: string): StoryCard {
  requireRoomMembership(roomId, userId);
  const card = cardByIdStatement.get(cardId);
  if (!card || card.room_id !== roomId) {
    throw new Error("Card not found.");
  }
  const timestamp = nowIso();
  createCommentStatement.run(cardId, userId, message.trim(), timestamp);
  touchRoomStatement.run(timestamp, roomId);
  const detail = getRoomDetail(roomId, userId);
  const updated = detail?.cards.find((entry) => entry.id === cardId);
  if (!updated) {
    throw new Error("Failed to create comment.");
  }
  return updated;
}

export function hasSeedData() {
  return (roomCountStatement.get()?.count ?? 0) > 0;
}

export function resetDatabase() {
  db.exec(`
    DELETE FROM card_comments;
    DELETE FROM story_cards;
    DELETE FROM room_members;
    DELETE FROM rooms;
    DELETE FROM sessions;
    DELETE FROM users;
    DELETE FROM sqlite_sequence;
  `);
}
