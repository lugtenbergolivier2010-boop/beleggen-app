import type { Currency, UserData } from "../types";

/** The colour of the engraved signs. Pink is kept for what you can press or drag, see styles.css. */
export const AQUA = "#5CF5E6";
/** Each holding has its own light, in tints of blue, aqua and pink. Green and red are left out: those mean gain and loss. */
const LIGHTS = [AQUA, "#DCE8FF", "#FF8FD2", "#8FB6FF", "#C9B8FF"];

/** By order of first purchase, so a holding keeps its light. */
export const lightOf = (user: UserData, id: string): string => {
  const n = Object.keys(user.instruments).indexOf(id);
  return LIGHTS[(n < 0 ? Object.keys(user.instruments).length : n) % LIGHTS.length]!;
};

export const sign: Record<Currency, string> = { EUR: "€", USD: "$" };
