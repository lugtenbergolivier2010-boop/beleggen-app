import type { Currency, UserData } from "../types";

/** Notes and coins are deep navy, and each holding has its own light on them. Green and red are left out: those mean gain and loss. */
const LIGHTS = ["#DCE8FF", "#FF8B3D", "#4EA8FF", "#35D0C6", "#FF8CC6"];
export const ICE = LIGHTS[0]!;

/** By order of first purchase, so a holding keeps its light. */
export const lightOf = (user: UserData, id: string): string => {
  const n = Object.keys(user.instruments).indexOf(id);
  return LIGHTS[(n < 0 ? Object.keys(user.instruments).length : n) % LIGHTS.length]!;
};

export const sign: Record<Currency, string> = { EUR: "€", USD: "$" };
