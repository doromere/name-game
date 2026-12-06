export type Question = {
  id: string;
  value: number;
  direction: string;
  text: string;
  manual: boolean;
  answer?: string;
};
export type Category = {
  id: string;
  title: string;
  subtitle: string;
  questions: Question[];
};
export type Player = {
  id: string;
  name: string;
  teamId: string;
  score: number;
  online: boolean;
};
export type Team = { id: string; name: string; score: number };
export type Submission = {
  text: string;
  submittedAt: number;
  grade: "correct" | "wrong" | null;
};
export type Game = {
  serverNow: number;
  code: string;
  title: string;
  teams: Team[];
  players: Player[];
  used: string[];
  phase: "lobby" | "board" | "question" | "review" | "finished";
  timer: number;
  penalty: boolean;
  historyCount: number;
  active: null | {
    questionId: string;
    question: Question;
    deadline: number | null;
    submissions: Record<string, Submission>;
    submissionCount: number;
  };
};
export type Session = {
  code: string;
  token: string;
  role: "host" | "player";
  playerId?: string;
};
