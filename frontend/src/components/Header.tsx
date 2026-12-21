import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { Bars3Icon, MoonIcon, SunIcon } from "@heroicons/react/24/outline";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { EnergyCheckInControl } from "./EnergyCheckInControl";
import { LAYOUT_WIDTH_DEFAULT } from "../constants/layout";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useCurrentTime } from "../hooks/useCurrentTime";
import { useEnergyCheckIn } from "../hooks/useEnergyCheckIn";

const AVATAR_PLACEHOLDER_SRC = "/placeholders/avatar.svg";

function navLinkClass({ isActive }: { isActive: boolean }) {
  return [
    "rounded-md px-2.5 py-1 text-sm font-medium transition-colors",
    isActive
      ? "bg-nav-active-bg text-nav-active-text"
      : "text-text-muted hover:bg-surface hover:text-today",
  ].join(" ");
}

type ViewNavProps = {
  dateQuery: string;
  className?: string;
  linkClassName?: string;
  /** Classes for the Weekly link only, used to hide it on phones. */
  weeklyLinkClassName?: string;
};

function ViewNav({
  dateQuery,
  className = "",
  linkClassName = "",
  weeklyLinkClassName = "",
}: ViewNavProps) {
  const cls = (state: { isActive: boolean }) => `${navLinkClass(state)} ${linkClassName}`;
  const weeklyCls = (state: { isActive: boolean }) => `${cls(state)} ${weeklyLinkClassName}`;
  return (
    <nav className={`items-center gap-1 ${className}`} aria-label="Views">
      <NavLink to={{ pathname: "/", search: dateQuery }} end className={cls}>
        Daily
      </NavLink>
      <NavLink to="/planning" className={cls}>
        Planning
      </NavLink>
      <NavLink to={{ pathname: "/weekly", search: dateQuery }} className={weeklyCls}>
        Weekly
      </NavLink>
      <NavLink to={{ pathname: "/monthly", search: dateQuery }} className={cls}>
        Monthly
      </NavLink>
    </nav>
  );
}

type HeaderProps = {
  widthClass?: string;
};

export function Header({ widthClass = LAYOUT_WIDTH_DEFAULT }: HeaderProps) {
  const { user, logout } = useAuth();
  const { preference, cyclePreference } = useTheme();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const energy = useEnergyCheckIn();
  const showEnergyCheckIn = user != null && (pathname === "/" || pathname === "/planning");
  const dateQuery = search || "";
  const now = useCurrentTime(1000);
  const clockLabel = now.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });

  const themeLabel =
    preference === "dark"
      ? "Theme: dark (click for light)"
      : preference === "light"
        ? "Theme: light (click for system)"
        : "Theme: system (click for dark)";

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <header className="shrink-0 border-b border-border bg-surface px-3 py-2 sm:px-6 lg:py-4">
      <div
        className={`mx-auto flex w-full flex-wrap items-center gap-x-3 gap-y-2 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4 ${widthClass}`}
      >
        <h1 className="text-xl text-text sm:text-2xl">Palander</h1>
        <time
          dateTime={now.toISOString()}
          className="hidden text-base font-medium tabular-nums text-text lg:block"
          aria-live="off"
        >
          {clockLabel}
        </time>
        <div className="ml-auto flex items-center justify-end gap-2 text-sm sm:gap-4 lg:ml-0">
          <ViewNav dateQuery={dateQuery} className="hidden lg:flex" />
          {showEnergyCheckIn && (
            <EnergyCheckInControl
              currentTier={energy.currentTier}
              disabled={energy.loading || energy.submitting}
              onSelect={(tier) => void energy.selectTier(tier)}
            />
          )}
          <button
            type="button"
            onClick={cyclePreference}
            className="rounded-md border border-border p-1.5 text-text-muted hover:border-today hover:text-today"
            aria-label={themeLabel}
            title={themeLabel}
          >
            {preference === "light" ? (
              <SunIcon className="h-5 w-5" aria-hidden />
            ) : (
              <MoonIcon className="h-5 w-5" aria-hidden />
            )}
          </button>
          {user && (
            <div className="flex items-center gap-2 sm:border-l sm:border-border sm:pl-4">
              <img
                src={AVATAR_PLACEHOLDER_SRC}
                alt=""
                width={36}
                height={36}
                className="hidden h-9 w-9 rounded-full border border-border object-cover sm:block"
              />
              <Menu as="div" className="relative">
                <MenuButton
                  type="button"
                  className="rounded-md border border-border p-1.5 text-text-muted hover:border-today hover:text-today"
                  aria-label="Account menu"
                >
                  <Bars3Icon className="h-5 w-5" aria-hidden />
                </MenuButton>
                <MenuItems
                  anchor="bottom end"
                  className="z-50 mt-1 min-w-[10rem] origin-top-right rounded-md border border-border bg-surface py-1 shadow-lg focus:outline-none"
                >
                  <MenuItem>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="block w-full px-3 py-2 text-left font-sans text-sm text-text hover:bg-bg data-[focus]:bg-bg"
                    >
                      Log out
                    </button>
                  </MenuItem>
                </MenuItems>
              </Menu>
            </div>
          )}
        </div>
        <ViewNav
          dateQuery={dateQuery}
          className="flex w-full lg:hidden"
          linkClassName="flex-1 py-1.5 text-center"
          weeklyLinkClassName="hidden md:block"
        />
      </div>
    </header>
  );
}