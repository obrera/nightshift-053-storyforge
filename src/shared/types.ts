export type CardStatus = "idea" | "drafting" | "review" | "done";
export type MemberRole = "owner" | "member";

export interface UserSummary {
  id: number;
  displayName: string;
  email: string;
}

export interface AuthUser extends UserSummary {
  joinedAt: string;
}

export interface AuthPayload {
  user: AuthUser | null;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface RegisterInput extends AuthCredentials {
  displayName: string;
}

export interface ApiError {
  error: string;
}

export interface PromptSuggestion {
  word: string;
  score: number;
  source: "meaning" | "trigger" | "adjective";
}

export interface RoomSummary {
  id: number;
  name: string;
  description: string;
  genre: string;
  inviteCode: string;
  memberCount: number;
  cardCount: number;
  updatedAt: string;
  role: MemberRole;
}

export interface CardComment {
  id: number;
  cardId: number;
  author: UserSummary;
  message: string;
  createdAt: string;
}

export interface StoryCard {
  id: number;
  roomId: number;
  title: string;
  premise: string;
  status: CardStatus;
  position: number;
  createdAt: string;
  updatedAt: string;
  createdBy: UserSummary;
  comments: CardComment[];
}

export interface RoomMember {
  id: number;
  displayName: string;
  email: string;
  role: MemberRole;
  joinedAt: string;
}

export interface RoomDetail extends RoomSummary {
  members: RoomMember[];
  cards: StoryCard[];
}

export interface DashboardPayload {
  user: AuthUser;
  rooms: RoomSummary[];
}

export interface RoomCreateInput {
  name: string;
  description: string;
  genre: string;
}

export interface JoinRoomInput {
  inviteCode: string;
}

export interface StoryCardInput {
  title: string;
  premise: string;
}

export interface StoryCardStatusInput {
  status: CardStatus;
}

export interface CardCommentInput {
  message: string;
}

export interface PromptSuggestionRequest {
  query: string;
}

export interface PromptSuggestionResponse {
  query: string;
  suggestions: PromptSuggestion[];
}

export interface SeedResponse {
  seeded: boolean;
  reason?: string;
  demoUsers?: Array<{ email: string; password: string; displayName: string }>;
}
