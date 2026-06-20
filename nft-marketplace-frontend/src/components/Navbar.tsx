import { NavLink } from "react-router-dom";
import { WalletConnectButton } from "./WalletConnectButton";

const tabs = [
  { to: "/", label: "Browse", end: true },
  { to: "/mint", label: "Mint" },
  { to: "/creator", label: "Creator" },
];

export function Navbar() {
  return (
    <nav className="flex h-14 items-center justify-between border-b border-zinc-200 bg-white px-5">
      <div className="flex items-center gap-2 font-display text-base font-medium text-zinc-900">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-600 text-xs font-bold text-white">
          N
        </span>
        nexus
      </div>

      <div className="flex gap-1 rounded-xl bg-zinc-50 p-1">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `rounded-lg px-3.5 py-1.5 text-sm transition-colors ${
                isActive
                  ? "bg-white font-medium text-zinc-900 shadow-sm"
                  : "text-zinc-500 hover:text-zinc-900"
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      <WalletConnectButton />
    </nav>
  );
}
