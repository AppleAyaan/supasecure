export type Level = {
  n: number;
  title: string;
  goal: string;
  kind: "select" | "member_insert";
  hint: string;
};

export const LEVELS: Level[] = [
  {
    n: 1,
    title: "Lock it",
    goal: "Right now anyone can read your vault. Make it readable only by its owner.",
    kind: "select",
    hint: "Each row has an owner column. auth.uid() is the logged-in user's id.",
  },
  {
    n: 2,
    title: "Team vault",
    goal: "Your vault has a teammate in the members table. The owner and teammates should read it, nobody else.",
    kind: "select",
    hint: "Every logged-in user is 'authenticated', including Mallory. Check the members table: auth.uid() in (select user_id from members).",
  },
  {
    n: 3,
    title: "Public + private",
    goal: "Your vault now has a public notice and a private flag. Anyone (even logged-out visitors) should read public rows; only you should read the private one.",
    kind: "select",
    hint: "Rows have an is_public column. Keep public rows open, and lock the rest to their owner.",
  },
  {
    n: 4,
    title: "The self-invite",
    goal: "Members can read your vault, but anyone can add themselves as a member. Only the vault owner should be able to add members.",
    kind: "member_insert",
    hint: "You can use the words vault and members as table names, e.g. (select owner from vault).",
  },
];

export const levelInfo = (n: number) => LEVELS.find((l) => l.n === n) ?? LEVELS[0];
export const nextLevel = (n: number) => LEVELS[LEVELS.findIndex((l) => l.n === n) + 1];
