import type { Currency, UserData } from "../types";

/** Each holding is a banknote with its own colour. Green and red are left out: those mean gain and loss. */
export const NOTES = ["#FF8B3D", "#4EA8FF", "#FFD23D", "#FF8CC6", "#35D0C6", "#C9D1D9"];

/** Colour by order of first purchase, so a holding keeps its colour. */
export const noteColor = (user: UserData, id: string): string => {
  const n = Object.keys(user.instruments).indexOf(id);
  return NOTES[(n < 0 ? Object.keys(user.instruments).length : n) % NOTES.length]!;
};

export const sign: Record<Currency, string> = { EUR: "€", USD: "$" };
