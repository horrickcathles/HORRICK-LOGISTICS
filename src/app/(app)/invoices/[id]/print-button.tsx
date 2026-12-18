"use client";

import { Printer } from "lucide-react";
import { buttonStyles } from "@/components/ui";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className={buttonStyles.secondary}>
      <Printer size={15} /> Print / save as PDF
    </button>
  );
}
