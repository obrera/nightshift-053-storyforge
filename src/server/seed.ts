import { hashPassword } from "./auth.js";
import { createCardComment, createRoom, createStoryCard, createUser, hasSeedData, joinRoomByInvite, resetDatabase, updateStoryCardStatus } from "./db.js";

const demoPassword = "storyforge-demo";

export function seedDatabase(force = false) {
  if (hasSeedData() && !force) {
    return {
      seeded: false,
      reason: "Database already contains rooms.",
      demoUsers: demoCredentials()
    };
  }

  if (force) {
    resetDatabase();
  }

  const lena = createUser({
    displayName: "Lena Vale",
    email: "lena@storyforge.demo",
    passwordHash: hashPassword(demoPassword)
  });
  const marc = createUser({
    displayName: "Marc Rowan",
    email: "marc@storyforge.demo",
    passwordHash: hashPassword(demoPassword)
  });
  const june = createUser({
    displayName: "June Hart",
    email: "june@storyforge.demo",
    passwordHash: hashPassword(demoPassword)
  });

  const midnightRoom = createRoom(lena.id, {
    name: "Midnight Archive",
    description: "Paranormal mystery writer room shaping an eight-episode season about a city library that rewrites memory.",
    genre: "Speculative Mystery"
  });
  joinRoomByInvite(marc.id, midnightRoom.inviteCode);
  joinRoomByInvite(june.id, midnightRoom.inviteCode);

  const card1 = createStoryCard(midnightRoom.id, lena.id, {
    title: "Episode 1 cold open",
    premise: "Open on a patron returning a book she never checked out, then reveal the margin notes predict the next death downtown."
  });
  createCardComment(midnightRoom.id, card1.id, marc.id, "The prophecy angle works better if the note names a missing block, not a person.");
  createCardComment(midnightRoom.id, card1.id, june.id, "Tie the librarian's guilt to the archive rules so the pilot conflict lands earlier.");

  const card2 = createStoryCard(midnightRoom.id, marc.id, {
    title: "Antagonist motive spine",
    premise: "Define why the city archivist wants to erase the witnesses instead of guarding the archive in secret."
  });
  updateStoryCardStatus(midnightRoom.id, card2.id, marc.id, "drafting");
  createCardComment(midnightRoom.id, card2.id, lena.id, "Push for a motive rooted in grief, not abstract stewardship.");

  const card3 = createStoryCard(midnightRoom.id, june.id, {
    title: "Season finale reversal",
    premise: "Draft the turn where the team learns the archive has been preserving their own failed timelines."
  });
  updateStoryCardStatus(midnightRoom.id, card3.id, june.id, "review");
  createCardComment(midnightRoom.id, card3.id, lena.id, "Need a cleaner handoff from cosmic reveal to emotional choice.");

  const harborRoom = createRoom(june.id, {
    name: "Harbor Station",
    description: "Character-first science fiction room for a drifting refuel station where every docked ship brings a fresh moral fracture.",
    genre: "Science Fiction Drama"
  });
  joinRoomByInvite(lena.id, harborRoom.inviteCode);

  const harborCard = createStoryCard(harborRoom.id, june.id, {
    title: "Dockworker union flashpoint",
    premise: "Frame the episode where the station AI chooses ration efficiency over human triage and sparks an organized shutdown."
  });
  updateStoryCardStatus(harborRoom.id, harborCard.id, june.id, "done");
  createCardComment(harborRoom.id, harborCard.id, lena.id, "This one feels ready. Keep the AI logic cold but internally coherent.");

  return {
    seeded: true,
    demoUsers: demoCredentials()
  };
}

function demoCredentials() {
  return [
    { email: "lena@storyforge.demo", password: demoPassword, displayName: "Lena Vale" },
    { email: "marc@storyforge.demo", password: demoPassword, displayName: "Marc Rowan" },
    { email: "june@storyforge.demo", password: demoPassword, displayName: "June Hart" }
  ];
}
