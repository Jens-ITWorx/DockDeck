/* @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DashboardLaunchHistory,
  type LaunchHistoryItem,
} from "../client/components/DashboardLaunchHistory";

const recent: LaunchHistoryItem[] = [
  {
    key: "app:plex",
    name: "Plex Media Server",
    href: "http://host.local:32400",
    icon: null,
    hint: "plex",
    lastOpenedAt: Date.now(),
    count: 3,
  },
];
const mostUsed: LaunchHistoryItem[] = [
  {
    key: "favorite:google",
    name: "Google",
    href: "https://google.com",
    icon: null,
    hint: "https://google.com",
    lastOpenedAt: Date.now() - 60_000,
    count: 8,
  },
];

describe("DashboardLaunchHistory", () => {
  afterEach(() => cleanup());

  it("switches between recent and most-used items and can be hidden", () => {
    render(
      <DashboardLaunchHistory
        recent={recent}
        mostUsed={mostUsed}
        hasHistory
        onLaunch={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    const section = screen.getByTestId("launch-history");
    expect(
      within(section).getByRole("link", { name: /Plex Media Server/ }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(section).getByRole("button", { name: "Veel gebruikt" }),
    );
    expect(
      within(section).getByRole("link", { name: /Google/ }),
    ).toBeInTheDocument();
    expect(
      within(section).queryByRole("link", { name: /Plex Media Server/ }),
    ).toBeNull();

    fireEvent.click(within(section).getByRole("button", { name: "Verbergen" }));
    expect(
      within(section).getByRole("button", { name: "Tonen" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(within(section).queryByRole("link", { name: /Google/ })).toBeNull();

    fireEvent.click(within(section).getByRole("button", { name: "Tonen" }));
    expect(
      within(section).getByRole("link", { name: /Google/ }),
    ).toBeInTheDocument();
  });

  it("exposes an explicit clear-history action", () => {
    const onClear = vi.fn();
    render(
      <DashboardLaunchHistory
        recent={recent}
        mostUsed={mostUsed}
        hasHistory
        onLaunch={vi.fn()}
        onClear={onClear}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Recente geschiedenis wissen" }),
    );

    expect(onClear).toHaveBeenCalledOnce();
  });

  it("collapses to a single hint line without history", () => {
    render(
      <DashboardLaunchHistory
        recent={[]}
        mostUsed={[]}
        hasHistory={false}
        onLaunch={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    const section = screen.getByTestId("launch-history");
    expect(section).toHaveClass("is-empty");
    expect(within(section).getByText(/verschijnen hier/)).toBeInTheDocument();
    expect(within(section).queryByRole("button")).toBeNull();
  });
});
