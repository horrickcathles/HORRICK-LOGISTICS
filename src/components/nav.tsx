"use client";

import { Fuel, Gauge, Route, Truck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/trips", label: "Trips", icon: Route },
  { href: "/trucks", label: "Trucks", icon: Truck },
  { href: "/drivers", label: "Drivers", icon: Users },
  { href: "/expenses", label: "Fuel & expenses", icon: Fuel },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col">
      {items.map(({ href, label, icon: Icon }) => {
        const active = path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative flex shrink-0 items-center gap-3 rounded-md px-3 py-2.5 text-sm whitespace-nowrap ${
              active ? "bg-ink-2 font-semibold text-white" : "text-white/65 hover:bg-ink-2/60 hover:text-white"
            }`}
          >
            {active && <span className="absolute inset-y-2 left-0 hidden w-1 rounded-r bg-signal lg:block" aria-hidden />}
            <Icon size={18} className={active ? "text-signal" : ""} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
