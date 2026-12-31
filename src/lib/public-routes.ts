import { GAME_KEYS } from "@/data/all-data/keys";
import { isPremiumGame } from "@/lib/premium-games";

export const publicRoutes = [
  "/",
  "/games",
  ...GAME_KEYS.filter(game => !isPremiumGame(game)).map(game => `/games/${game}`),
  "/premium",
  "/themes",
  "/faq",
  "/how-to-play",
  "/word-games",
  "/daily-puzzle-games",
  "/puzzle-games",
  "/daily-puzzle-archive",
  "/about-tasally",
  "/what-is-tasally",
  "/tasally-games",
  "/blog",
  "/learning-log",
  "/تسالي",
  "/العاب-تسالي",
  "/العاب-ذكاء-يومية",
];

export const privateRoutes = [
  "/api/",
  "/admin",
  "/login",
  "/profile",
  "/groups",
  "/badges",
  "/leaderboard",
  "/set-password",
  "/search",
  ...GAME_KEYS.filter(isPremiumGame).map(game => `/games/${game}`),
];
