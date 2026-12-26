import type { CSSProperties } from "react";
import { Icon } from "./Icon";

export const TABS = [["", "portfolio", "Portfolio"], ["add", "add", "Add"], ["compare", "compare", "Compare"], ["settings", "settings", "Settings"]] as const;
/** A holding belongs to the portfolio. */
export const tabOf = (page: string) => Math.max(0, TABS.findIndex(([to]) => to === page));

/** A bar of glass that floats over the page, with a lens that slides to the open tab. */
export function TabBar({ at }: { at: number }) {
  return (
    <>
      <div className="mist" aria-hidden="true" />
      <nav aria-label="Main" style={{ "--at": at } as CSSProperties}>
        <span className="lens" aria-hidden="true"><i key={at} /></span>
        {TABS.map(([to, icon, name], n) => (
          <a key={to} href={`#/${to}`} aria-current={n === at ? "page" : undefined}><Icon name={icon} />{name}</a>))}
      </nav>
    </>
  );
}
