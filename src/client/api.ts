import type {
  AuthCredentials,
  AuthPayload,
  CardCommentInput,
  DashboardPayload,
  PromptSuggestionResponse,
  RegisterInput,
  RoomCreateInput,
  RoomDetail,
  SeedResponse,
  StoryCard,
  StoryCardInput
} from "../shared/types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  if (!response.ok) {
    const fallback = `Request failed with ${response.status}`;
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await response.json()) as { error?: string };
      throw new Error(body.error ?? fallback);
    }
    throw new Error((await response.text()) || fallback);
  }

  return response.json() as Promise<T>;
}

export const api = {
  getSession: () => request<AuthPayload>("/api/auth/session"),
  register: (input: RegisterInput) => request<AuthPayload>("/api/auth/register", { method: "POST", body: JSON.stringify(input) }),
  login: (input: AuthCredentials) => request<AuthPayload>("/api/auth/login", { method: "POST", body: JSON.stringify(input) }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  seed: (force = false) => request<SeedResponse>("/api/seed", { method: "POST", body: JSON.stringify({ force }) }),
  getDashboard: () => request<DashboardPayload>("/api/dashboard"),
  getRoom: (roomId: number) => request<RoomDetail>(`/api/rooms/${roomId}`),
  createRoom: (input: RoomCreateInput) => request<RoomDetail>("/api/rooms", { method: "POST", body: JSON.stringify(input) }),
  joinRoom: (inviteCode: string) => request<RoomDetail>("/api/rooms/join", { method: "POST", body: JSON.stringify({ inviteCode }) }),
  createCard: (roomId: number, input: StoryCardInput) =>
    request<StoryCard>(`/api/rooms/${roomId}/cards`, { method: "POST", body: JSON.stringify(input) }),
  updateCardStatus: (roomId: number, cardId: number, status: StoryCard["status"]) =>
    request<StoryCard>(`/api/rooms/${roomId}/cards/${cardId}/status`, { method: "PUT", body: JSON.stringify({ status }) }),
  addComment: (roomId: number, cardId: number, input: CardCommentInput) =>
    request<StoryCard>(`/api/rooms/${roomId}/cards/${cardId}/comments`, { method: "POST", body: JSON.stringify(input) }),
  getPromptSuggestions: (query: string) =>
    request<PromptSuggestionResponse>(`/api/prompts/suggestions?query=${encodeURIComponent(query)}`)
};
