"use client";

import { ArrowDownToLine, ArrowUp, CreditCard, Repeat } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { SPRING_PRESS } from "../../../lib/ease";
import { useMessages } from "../../../lib/i18n";
import { type WalletCardMessages, walletCardMessages } from "./messages";
import type { WalletAction } from "./types";

/**
 * Row of primary wallet actions rendered icon-over-label, with a spring press.
 */
export function WalletActions({
  onSend,
  onDeposit,
  onSwap,
  onBuy,
  actions: customActions,
  labels,
}: {
  onSend?: () => void;
  onDeposit?: () => void;
  onSwap?: () => void;
  onBuy?: () => void;
  actions?: WalletAction[];
  labels?: Partial<WalletCardMessages>;
}) {
  const reduce = useReducedMotion();
  const t = useMessages("walletCard", walletCardMessages, labels);

  const actions: WalletAction[] = customActions ?? [
    { id: "send", label: t("send"), icon: <ArrowUp />, onClick: onSend },
    { id: "deposit", label: t("deposit"), icon: <ArrowDownToLine />, onClick: onDeposit },
    { id: "swap", label: t("swap"), icon: <Repeat />, onClick: onSwap },
    { id: "buy", label: t("buy"), icon: <CreditCard />, onClick: onBuy },
  ];

  return (
    <div className="flex items-start justify-between gap-2">
      {actions.map(({ id, label, icon, onClick, disabled }) => (
        <motion.button
          key={id}
          type="button"
          onClick={onClick}
          disabled={disabled}
          whileTap={reduce ? undefined : { scale: 0.94 }}
          transition={SPRING_PRESS}
          className="flex min-w-0 flex-1 flex-col items-center gap-2 rounded-md text-center outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-muted text-foreground sm:size-12 [&>svg]:size-5">
            {icon}
          </span>
          <span className="text-xs font-medium text-muted-foreground">
            {label}
          </span>
        </motion.button>
      ))}
    </div>
  );
}
