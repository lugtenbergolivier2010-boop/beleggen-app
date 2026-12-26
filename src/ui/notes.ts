import type { Currency, UserData } from "../types";

/** The one colour that stands out from black and blue: a bright coral. For the sign, the coin and the main button. */
export const CORAL = "#FF654A";
/** Each holding has its own light, in tints of coral and blue. Green and red are left out: those mean gain and loss. */
const LIGHTS = [CORAL, "#DCE8FF", "#5AA8FF", "#FFA58F", "#8FA6F0"];

/** By order of first purchase, so a holding keeps its light. */
export const lightOf = (user: UserData, id: string): string => {
  const n = Object.keys(user.instruments).indexOf(id);
  return LIGHTS[(n < 0 ? Object.keys(user.instruments).length : n) % LIGHTS.length]!;
};

export const sign: Record<Currency, string> = { EUR: "€", USD: "$" };
