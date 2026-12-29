/** Remembers the collapsed desktop sidebar ("slim"). Read by the (app) layout, so it renders right the first time. */
export const NAV_COOKIE = "vital-nav";

/** Sidebar row: icon over label on the slim rail, side by side in the full sidebar. */
export const RAIL =
  "flex-col gap-1 px-1 py-2 text-center text-micro navfull:flex-row navfull:gap-3 navfull:px-3.5 navfull:py-2.5 navfull:text-left navfull:text-ui";

/** Length of the glass drop's leap in the sidebar and the hamburger menu; the menu stays open for it. */
export const DRAWER_JUMP_MS = 620;
