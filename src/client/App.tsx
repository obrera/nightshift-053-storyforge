import { FormEvent, useEffect, useState } from "react";

import { api } from "./api";

import type {
  AuthUser,
  CardStatus,
  PromptSuggestion,
  RoomCreateInput,
  RoomDetail,
  RoomSummary,
  StoryCardInput
} from "../shared/types";

const statusOrder: CardStatus[] = ["idea", "drafting", "review", "done"];
const statusLabels: Record<CardStatus, string> = {
  idea: "Idea",
  drafting: "Drafting",
  review: "Review",
  done: "Done"
};

const emptyRegister = {
  displayName: "",
  email: "",
  password: ""
};

const emptyLogin = {
  email: "",
  password: ""
};

const emptyRoom: RoomCreateInput = {
  name: "",
  description: "",
  genre: ""
};

const emptyCard: StoryCardInput = {
  title: "",
  premise: ""
};

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<number | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [registerDraft, setRegisterDraft] = useState(emptyRegister);
  const [loginDraft, setLoginDraft] = useState(emptyLogin);
  const [roomDraft, setRoomDraft] = useState(emptyRoom);
  const [joinCode, setJoinCode] = useState("");
  const [cardDraft, setCardDraft] = useState(emptyCard);
  const [commentDraft, setCommentDraft] = useState("");
  const [promptQuery, setPromptQuery] = useState("haunted archive");
  const [promptResults, setPromptResults] = useState<PromptSuggestion[]>([]);
  const [notice, setNotice] = useState("Loading StoryForge...");
  const [busy, setBusy] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);

  useEffect(() => {
    void bootstrap();
  }, []);

  useEffect(() => {
    if (!room) {
      setSelectedCardId(null);
      return;
    }
    const currentExists = room.cards.some((card) => card.id === selectedCardId);
    if (!currentExists) {
      setSelectedCardId(room.cards[0]?.id ?? null);
    }
  }, [room, selectedCardId]);

  const selectedCard = room?.cards.find((card) => card.id === selectedCardId) ?? null;

  async function bootstrap() {
    setBusy(true);
    try {
      const session = await api.getSession();
      if (!session.user) {
        setUser(null);
        setRooms([]);
        setRoom(null);
        setNotice("Register or log in to enter a writer room.");
      } else {
        setUser(session.user);
        await loadWorkspace(undefined, session.user);
        setNotice(`Welcome back, ${session.user.displayName}.`);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Failed to initialize app.");
    } finally {
      setBusy(false);
      setBootstrapped(true);
    }
  }

  async function loadWorkspace(preferredRoomId?: number, activeUser = user) {
    const dashboard = await api.getDashboard();
    setUser(activeUser ?? dashboard.user);
    setRooms(dashboard.rooms);

    const nextRoomId = preferredRoomId ?? selectedRoomId ?? dashboard.rooms[0]?.id ?? null;
    if (!nextRoomId) {
      setSelectedRoomId(null);
      setRoom(null);
      return;
    }

    const nextRoom = await api.getRoom(nextRoomId);
    setSelectedRoomId(nextRoom.id);
    setRoom(nextRoom);
  }

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = await api.register(registerDraft);
      if (payload.user) {
        setUser(payload.user);
        await loadWorkspace(undefined, payload.user);
        setRegisterDraft(emptyRegister);
        setNotice(`Account created for ${payload.user.displayName}.`);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = await api.login(loginDraft);
      if (payload.user) {
        setUser(payload.user);
        await loadWorkspace(undefined, payload.user);
        setLoginDraft(emptyLogin);
        setNotice(`Signed in as ${payload.user.displayName}.`);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSeed(force: boolean) {
    setBusy(true);
    try {
      const result = await api.seed(force);
      const creds = result.demoUsers?.map((entry) => `${entry.email} / ${entry.password}`).join(" | ");
      setNotice(result.seeded ? `Demo data loaded. ${creds ?? ""}` : result.reason ?? "Seed skipped.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Seed failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await api.logout();
      setUser(null);
      setRooms([]);
      setRoom(null);
      setSelectedRoomId(null);
      setSelectedCardId(null);
      setPromptResults([]);
      setNotice("Signed out.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Logout failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await api.createRoom(roomDraft);
      setRoomDraft(emptyRoom);
      await loadWorkspace(created.id);
      setNotice(`Created room ${created.name}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to create room.");
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const joined = await api.joinRoom(joinCode);
      setJoinCode("");
      await loadWorkspace(joined.id);
      setNotice(`Joined ${joined.name}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to join room.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room) return;
    setBusy(true);
    try {
      await api.createCard(room.id, cardDraft);
      setCardDraft(emptyCard);
      await loadWorkspace(room.id);
      setNotice("Story card added.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to add card.");
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveCard(cardId: number, status: CardStatus) {
    if (!room) return;
    setBusy(true);
    try {
      await api.updateCardStatus(room.id, cardId, status);
      await loadWorkspace(room.id);
      setNotice(`Moved card to ${statusLabels[status]}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to update card.");
    } finally {
      setBusy(false);
    }
  }

  async function handleComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || !selectedCard) return;
    setBusy(true);
    try {
      await api.addComment(room.id, selectedCard.id, { message: commentDraft });
      setCommentDraft("");
      await loadWorkspace(room.id);
      setNotice("Comment added.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to add comment.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePromptLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = await api.getPromptSuggestions(promptQuery);
      setPromptResults(payload.suggestions);
      setNotice(`Fetched ${payload.suggestions.length} prompt suggestions for "${payload.query}".`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to fetch suggestions.");
    } finally {
      setBusy(false);
    }
  }

  if (!bootstrapped) {
    return <div className="boot-screen">Loading StoryForge...</div>;
  }

  if (!user) {
    return (
      <div className="auth-shell">
        <section className="auth-hero glass">
          <p className="eyebrow">Nightshift Build 053</p>
          <h1>StoryForge</h1>
          <p className="lead">
            A shared writer room for outlining scenes, trading notes, moving ideas through draft review, and pulling live prompt fuel from Datamuse.
          </p>
          <div className="feature-strip">
            <span>Real auth</span>
            <span>Shared rooms</span>
            <span>Invite codes</span>
            <span>Card workflow</span>
            <span>Comment timeline</span>
            <span>Prompt suggestions</span>
          </div>
        </section>

        <section className="auth-panels">
          <article className="glass auth-card">
            <div className="tab-row">
              <button className={authMode === "login" ? "active-tab" : ""} onClick={() => setAuthMode("login")}>
                Log In
              </button>
              <button className={authMode === "register" ? "active-tab" : ""} onClick={() => setAuthMode("register")}>
                Register
              </button>
            </div>

            {authMode === "login" ? (
              <form className="form-stack" onSubmit={handleLogin}>
                <label>
                  Email
                  <input
                    type="email"
                    value={loginDraft.email}
                    onChange={(event) => setLoginDraft({ ...loginDraft, email: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={loginDraft.password}
                    onChange={(event) => setLoginDraft({ ...loginDraft, password: event.target.value })}
                    required
                  />
                </label>
                <button className="primary" type="submit" disabled={busy}>
                  Enter writer room
                </button>
              </form>
            ) : (
              <form className="form-stack" onSubmit={handleRegister}>
                <label>
                  Display name
                  <input
                    value={registerDraft.displayName}
                    onChange={(event) => setRegisterDraft({ ...registerDraft, displayName: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    value={registerDraft.email}
                    onChange={(event) => setRegisterDraft({ ...registerDraft, email: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={registerDraft.password}
                    onChange={(event) => setRegisterDraft({ ...registerDraft, password: event.target.value })}
                    required
                  />
                </label>
                <button className="primary" type="submit" disabled={busy}>
                  Create account
                </button>
              </form>
            )}
          </article>

          <article className="glass auth-card">
            <h2>Quick local demo</h2>
            <p className="muted">
              Seed shared demo rooms, then sign in with one of the seeded accounts. Authenticated actions still use the real session actor for any new card moves or comments.
            </p>
            <div className="demo-actions">
              <button className="secondary" onClick={() => void handleSeed(false)} disabled={busy}>
                Seed if empty
              </button>
              <button className="ghost" onClick={() => void handleSeed(true)} disabled={busy}>
                Reset demo data
              </button>
            </div>
            <div className="demo-creds">
              <p>`lena@storyforge.demo` / `storyforge-demo`</p>
              <p>`marc@storyforge.demo` / `storyforge-demo`</p>
              <p>`june@storyforge.demo` / `storyforge-demo`</p>
            </div>
          </article>
        </section>

        <p className="notice-banner">{notice}</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar glass">
        <div>
          <p className="eyebrow">Nightshift Build 053</p>
          <h1>StoryForge</h1>
          <p className="muted">Collaborative writer rooms with real sessions, shared state, and live prompt scaffolding.</p>
        </div>
        <div className="topbar-actions">
          <div className="identity-chip">
            <strong>{user.displayName}</strong>
            <span>{user.email}</span>
          </div>
          <button className="ghost" onClick={() => void handleLogout()} disabled={busy}>
            Log out
          </button>
        </div>
      </header>

      <p className="notice-banner">{notice}</p>

      <main className="workspace-grid">
        <aside className="sidebar-stack">
          <section className="glass section-card">
            <div className="section-head">
              <h2>Your rooms</h2>
              <span>{rooms.length}</span>
            </div>
            <div className="room-list">
              {rooms.map((entry) => (
                <button
                  key={entry.id}
                  className={`room-tile ${entry.id === selectedRoomId ? "active-room" : ""}`}
                  onClick={() => void loadWorkspace(entry.id)}
                >
                  <strong>{entry.name}</strong>
                  <span>{entry.genre}</span>
                  <small>
                    {entry.memberCount} members • {entry.cardCount} cards
                  </small>
                </button>
              ))}
              {!rooms.length ? <p className="muted">Create or join a room to begin.</p> : null}
            </div>
          </section>

          <section className="glass section-card">
            <h2>Create room</h2>
            <form className="form-stack" onSubmit={handleCreateRoom}>
              <label>
                Name
                <input value={roomDraft.name} onChange={(event) => setRoomDraft({ ...roomDraft, name: event.target.value })} required />
              </label>
              <label>
                Genre
                <input value={roomDraft.genre} onChange={(event) => setRoomDraft({ ...roomDraft, genre: event.target.value })} required />
              </label>
              <label>
                Room brief
                <textarea
                  rows={4}
                  value={roomDraft.description}
                  onChange={(event) => setRoomDraft({ ...roomDraft, description: event.target.value })}
                  required
                />
              </label>
              <button className="primary" type="submit" disabled={busy}>
                Create shared room
              </button>
            </form>
          </section>

          <section className="glass section-card">
            <h2>Join by invite code</h2>
            <form className="inline-form" onSubmit={handleJoinRoom}>
              <input value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} placeholder="AB12CD34" required />
              <button className="secondary" type="submit" disabled={busy}>
                Join
              </button>
            </form>
          </section>
        </aside>

        <section className="content-stack">
          {room ? (
            <>
              <section className="glass section-card">
                <div className="room-head">
                  <div>
                    <h2>{room.name}</h2>
                    <p className="muted">{room.description}</p>
                  </div>
                  <div className="room-meta">
                    <span>Genre: {room.genre}</span>
                    <span>Invite: {room.inviteCode}</span>
                    <span>
                      {room.memberCount} members • {room.cardCount} cards
                    </span>
                  </div>
                </div>
                <div className="member-row">
                  {room.members.map((member) => (
                    <div key={member.id} className="member-chip">
                      <strong>{member.displayName}</strong>
                      <span>{member.role}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="board-layout">
                <div className="glass section-card board-column-wrap">
                  <div className="section-head">
                    <h2>Story board</h2>
                    <span>Shared workflow</span>
                  </div>
                  <div className="board-columns">
                    {statusOrder.map((status) => {
                      const cards = room.cards.filter((card) => card.status === status);
                      return (
                        <section key={status} className="status-column">
                          <header>
                            <h3>{statusLabels[status]}</h3>
                            <span>{cards.length}</span>
                          </header>
                          <div className="column-cards">
                            {cards.map((card) => (
                              <article
                                key={card.id}
                                className={`story-card ${selectedCardId === card.id ? "selected-card" : ""}`}
                                onClick={() => setSelectedCardId(card.id)}
                              >
                                <strong>{card.title}</strong>
                                <p>{card.premise}</p>
                                <small>
                                  {card.comments.length} comments • {card.createdBy.displayName}
                                </small>
                                <div className="status-actions">
                                  {statusOrder.map((candidate) => (
                                    <button
                                      key={candidate}
                                      className={candidate === card.status ? "status-chip active-status" : "status-chip"}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        if (candidate !== card.status) {
                                          void handleMoveCard(card.id, candidate);
                                        }
                                      }}
                                    >
                                      {statusLabels[candidate]}
                                    </button>
                                  ))}
                                </div>
                              </article>
                            ))}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </div>

                <div className="detail-stack">
                  <section className="glass section-card">
                    <h2>Add story card</h2>
                    <form className="form-stack" onSubmit={handleCreateCard}>
                      <label>
                        Title
                        <input value={cardDraft.title} onChange={(event) => setCardDraft({ ...cardDraft, title: event.target.value })} required />
                      </label>
                      <label>
                        Premise
                        <textarea
                          rows={5}
                          value={cardDraft.premise}
                          onChange={(event) => setCardDraft({ ...cardDraft, premise: event.target.value })}
                          required
                        />
                      </label>
                      <button className="primary" type="submit" disabled={busy}>
                        Add to idea column
                      </button>
                    </form>
                  </section>

                  <section className="glass section-card">
                    <div className="section-head">
                      <h2>Card timeline</h2>
                      <span>{selectedCard ? statusLabels[selectedCard.status] : "No card selected"}</span>
                    </div>
                    {selectedCard ? (
                      <>
                        <h3>{selectedCard.title}</h3>
                        <p className="muted">{selectedCard.premise}</p>
                        <div className="timeline-list">
                          {selectedCard.comments.map((comment) => (
                            <article key={comment.id} className="timeline-item">
                              <div>
                                <strong>{comment.author.displayName}</strong>
                                <span>{new Date(comment.createdAt).toLocaleString()}</span>
                              </div>
                              <p>{comment.message}</p>
                            </article>
                          ))}
                          {!selectedCard.comments.length ? <p className="muted">No notes yet. Leave the first craft comment.</p> : null}
                        </div>
                        <form className="inline-comment" onSubmit={handleComment}>
                          <textarea
                            rows={3}
                            value={commentDraft}
                            onChange={(event) => setCommentDraft(event.target.value)}
                            placeholder="Leave a note on beats, character logic, or scene pressure..."
                            required
                          />
                          <button className="secondary" type="submit" disabled={busy}>
                            Post comment
                          </button>
                        </form>
                      </>
                    ) : (
                      <p className="muted">Select a card to inspect the full premise and comment trail.</p>
                    )}
                  </section>

                  <section className="glass section-card">
                    <h2>Prompt suggestion panel</h2>
                    <form className="inline-form" onSubmit={handlePromptLookup}>
                      <input value={promptQuery} onChange={(event) => setPromptQuery(event.target.value)} placeholder="haunted archive, starved colony, broken vow..." required />
                      <button className="primary" type="submit" disabled={busy}>
                        Suggest
                      </button>
                    </form>
                    <div className="prompt-grid">
                      {promptResults.map((result) => (
                        <article key={`${result.source}-${result.word}`} className="prompt-chip">
                          <strong>{result.word}</strong>
                          <span>{result.source}</span>
                        </article>
                      ))}
                      {!promptResults.length ? <p className="muted">Ask the backend for Datamuse-backed inspiration and hooks.</p> : null}
                    </div>
                  </section>
                </div>
              </section>
            </>
          ) : (
            <section className="glass empty-state">
              <h2>No room selected</h2>
              <p className="muted">Create a writer room or join one by invite code to unlock the board, comments, and prompt tooling.</p>
            </section>
          )}
        </section>
      </main>
    </div>
  );
}
