// @vitest-environment jsdom
/**
 * The chat's quick-actions dropdown: every item, opening/closing, and feedback.
 * Server actions are mocked; the Gemini integration itself is covered by src/lib/ai tests.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  askAssistant: vi.fn(),
  getAssistantSuggestions: vi.fn(),
  analyzeFoodImage: vi.fn(),
  logPhotoEstimate: vi.fn(),
}));
vi.mock("@/app/actions/assistant", () => actions);
// next/link needs the app router; a plain anchor is enough to check where an item goes.
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        e.preventDefault();
        rest.onClick?.(e);
      }}
    >
      {children}
    </a>
  ),
}));

import { AssistantChat } from "./AssistantChat";

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn() as unknown as Element["scrollTo"];
  sessionStorage.clear();
  actions.askAssistant.mockResolvedValue({ ok: true, reply: "You're doing well today." });
  actions.getAssistantSuggestions.mockResolvedValue({
    ok: true,
    suggestions: [{ title: "Add a fruit", detail: "A banana at 4 pm adds fibre.", ask: "Which fruit is best?" }],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function setup() {
  const user = userEvent.setup();
  render(<AssistantChat storageKey="test-chat" firstName="Asha" />);
  const trigger = screen.getByRole("button", { name: "Quick actions" });
  const open = async () => {
    await user.click(trigger);
    return screen.getByRole("menu", { name: "Quick actions" });
  };
  return { user, trigger, open };
}

describe("quick-actions dropdown", () => {
  it("opens and closes with the button, Escape and a tap outside", async () => {
    const { user, trigger, open } = setup();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    await open();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    // Focus moves into the menu for keyboard users.
    expect(document.activeElement?.getAttribute("role")).toBe("menuitem");

    await user.click(trigger);
    expect(screen.queryByRole("menu")).toBeNull();

    await open();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await open();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("Check my nutrition: asks Gemini about today and shows the reply", async () => {
    const { user, open } = setup();
    await user.click(within(await open()).getByRole("menuitem", { name: /check my nutrition/i }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(actions.askAssistant).toHaveBeenCalledWith({ message: "How is my nutrition looking today?", history: [] });
    expect(await screen.findByText("You're doing well today.")).toBeTruthy();
  });

  it("Get tips: loads contextual suggestions and shows them", async () => {
    const { user, open } = setup();
    await user.click(within(await open()).getByRole("menuitem", { name: /get tips/i }));
    expect(actions.getAssistantSuggestions).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/A banana at 4 pm adds fibre\./)).toBeTruthy();
  });

  it("Track water: links to the water tracker and closes the menu", async () => {
    const { user, open } = setup();
    const link = within(await open()).getByRole("menuitem", { name: /track water/i });
    expect(link.getAttribute("href")).toBe("/water");
    await user.click(link);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("every suggested question sends exactly that question", async () => {
    const { user, open } = setup();
    const questions = within(await open())
      .getAllByRole("menuitem")
      .map((el) => el.textContent?.trim() ?? "")
      .filter((t) => t.endsWith("?"));
    expect(questions.length).toBeGreaterThanOrEqual(5);
    await user.keyboard("{Escape}");

    for (const [i, q] of questions.entries()) {
      actions.askAssistant.mockClear();
      await user.click(within(await open()).getByRole("menuitem", { name: q }));
      expect(screen.queryByRole("menu")).toBeNull();
      expect(actions.askAssistant).toHaveBeenCalledTimes(1);
      expect(actions.askAssistant.mock.calls[0][0].message).toBe(q);
      // The question appears in the chat, then its reply (so the next item is enabled again).
      await waitFor(() => expect(screen.getAllByText("You're doing well today.")).toHaveLength(i + 1));
    }
  });

  it("shows the error when an action fails", async () => {
    actions.askAssistant.mockResolvedValueOnce({ ok: false, error: "Gemini is temporarily unavailable. Please try again in a little while." });
    const { user, open } = setup();
    await user.click(within(await open()).getByRole("menuitem", { name: /check my nutrition/i }));
    expect((await screen.findByRole("alert")).textContent).toContain("temporarily unavailable");
    expect(screen.getByText("Not answered")).toBeTruthy();
  });

  it("while a reply is loading, actions are disabled and the menu says why", async () => {
    let finish: (v: unknown) => void = () => {};
    actions.askAssistant.mockReturnValueOnce(new Promise((r) => (finish = r)));
    const { user, open } = setup();
    await user.click(within(await open()).getByRole("menuitem", { name: /check my nutrition/i }));

    const menu = await open();
    expect(within(menu).getByRole("status").textContent).toMatch(/wait for the current reply/i);
    expect((within(menu).getByRole("menuitem", { name: /get tips/i }) as HTMLButtonElement).disabled).toBe(true);
    // Navigation needs no reply, so Track water stays usable.
    expect(within(menu).getByRole("menuitem", { name: /track water/i }).getAttribute("href")).toBe("/water");

    await act(async () => finish({ ok: true, reply: "Done." }));
    await waitFor(() => expect((within(menu).getByRole("menuitem", { name: /get tips/i }) as HTMLButtonElement).disabled).toBe(false));
    expect(within(menu).queryByRole("status")).toBeNull();
  });
});
