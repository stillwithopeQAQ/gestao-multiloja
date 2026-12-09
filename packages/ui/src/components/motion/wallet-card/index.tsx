"use client";
// beui.dev/components/blocks/wallet-card

import { Bell, ChevronDown, Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";
import { ActionSwapText } from "../action-swap";
import { Button } from "../button";
import { useLocale, useMessages } from "../../../lib/i18n";
import { cn } from "@workspace/ui/lib/utils";
import { AccountSwitcher } from "./account-switcher";
import { WalletActions } from "./actions";
import { BalanceDelta } from "./balance-delta";
import { type WalletCardMessages, walletCardMessages } from "./messages";
import { SearchBar } from "./search-bar";
import type { WalletCardProps as WalletCardBaseProps } from "./types";

export { type WalletCardMessages, walletCardMessages } from "./messages";
export type { WalletAccount, WalletAction } from "./types";

export interface WalletCardProps extends WalletCardBaseProps {
  /** Override any built-in string. */
  labels?: Partial<WalletCardMessages>;
}

/**
 * Composed wallet overview card: an account switcher whose trigger morphs open
 * into a full-width panel, a search icon that morphs into a search bar, a
 * rolling balance with a transient change indicator, and Send / Deposit
 * actions. Actions and search are plain callbacks — the resulting flow is left
 * to the consumer.
 */
export function WalletCard({
  accounts,
  accountId,
  defaultAccountId,
  onAccountChange,
  balance,
  balancePrefix = "$",
  balanceOnly = false,
  showTools = true,
  headerEnd,
  actions,
  balanceDetails,
  balanceClassName,
  defaultChange,
  defaultBalanceHidden = false,
  onSend,
  onDeposit,
  onSwap,
  onBuy,
  searchPlaceholder,
  searchRecent,
  onSearchChange,
  onSearchSubmit,
  hasNotifications = false,
  onNotifications,
  labels,
  className,
}: WalletCardProps) {
  const t = useMessages("walletCard", walletCardMessages, labels);
  const { locale } = useLocale();
  const accountControlled = accountId !== undefined;
  const [internalAccountId, setInternalAccountId] = useState(
    defaultAccountId ?? accounts[0]?.id,
  );
  const [balanceHidden, setBalanceHidden] = useState(defaultBalanceHidden);
  const [detailsOpen, setDetailsOpen] = useState(balanceDetails?.defaultOpen ?? false);
  const detailsId = useId();
  const balanceMasked = !balanceDetails && balanceHidden;

  const shownBalance = `${balancePrefix}${balance.toLocaleString(locale ?? "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const maskedBalance = "*".repeat(7);
  const activeAccountId = accountControlled ? accountId : internalAccountId;
  const activeAccount =
    accounts.find((a) => a.id === activeAccountId) ?? accounts[0];

  const handleAccountChange = (id: string) => {
    if (!accountControlled) setInternalAccountId(id);
    onAccountChange?.(id);
  };

  return (
    <div
      className={cn(
        "relative w-full max-w-xs overflow-hidden rounded-4xl border border-border p-6",
        className,
      )}
    >
      {/* relative anchor so the switcher + search panels span the whole row */}
      <div className="relative flex items-center justify-between gap-2">
        {balanceOnly || (balanceDetails && accounts.length === 1) ? <div className="flex items-center gap-2 text-sm font-medium">
          {activeAccount?.avatar}{activeAccount?.name}
        </div> : <AccountSwitcher
          accounts={accounts}
          activeAccount={activeAccount}
          onSelect={handleAccountChange}
          labels={labels}
        />}

        {headerEnd}
        {!balanceOnly && showTools && <div className="flex shrink-0 items-center gap-1">
          <SearchBar
            placeholder={searchPlaceholder}
            recent={searchRecent}
            onChange={onSearchChange}
            onSubmit={onSearchSubmit}
            labels={labels}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={onNotifications}
            aria-label={t("notifications")}
            className="relative"
          >
            <Bell className="h-4 w-4" />
            {hasNotifications ? (
              <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
            ) : null}
          </Button>
        </div>}
      </div>

      <div className="mt-6 flex flex-col items-center text-center">
        <div className="flex items-center gap-1.5">
          <p className="text-xs text-muted-foreground">{t("balance")}</p>
          {balanceDetails ? <button
            type="button"
            onClick={() => setDetailsOpen(open => !open)}
            aria-label={detailsOpen ? balanceDetails.closeLabel : balanceDetails.openLabel}
            aria-expanded={detailsOpen}
            aria-controls={detailsId}
            className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronDown aria-hidden="true" className={cn("size-4 motion-safe:transition-transform", detailsOpen && "rotate-180")} />
          </button> : <button
            type="button"
            onClick={() => setBalanceHidden((h) => !h)}
            aria-label={t(balanceHidden ? "showBalance" : "hideBalance")}
            aria-pressed={balanceHidden}
            className="text-muted-foreground outline-none transition-colors hover:text-foreground"
          >
            {balanceHidden ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
          </button>}
        </div>
        {/* One ActionSwapText swaps the number and the asterisk mask with a
            per-letter cascade — same baseline, no overlap or layout shift. */}
        <ActionSwapText
          value={balanceMasked ? "hidden" : shownBalance}
          animation="cascade"
          className={cn("text-3xl font-semibold text-foreground", balanceClassName)}
        >
          {balanceMasked ? maskedBalance : shownBalance}
        </ActionSwapText>
        {balanceMasked ? (
          <div className="mt-2 flex h-7 items-center justify-center">
            <span className="translate-y-[3px] text-sm font-semibold text-muted-foreground leading-none tracking-[0.3em]">
              *****
            </span>
          </div>
        ) : balanceDetails ? null : (
          <BalanceDelta
            balance={balance}
            initialChange={defaultChange}
            prefix={balancePrefix}
          />
        )}
      </div>

      {!balanceOnly && <div className="mt-6">
        <WalletActions
          onSend={onSend}
          onDeposit={onDeposit}
          onSwap={onSwap}
          onBuy={onBuy}
          actions={actions}
          labels={labels}
        />
      </div>}
      {balanceDetails && <div hidden={!detailsOpen} id={detailsId} className="mt-4 border-t pt-4">
        {detailsOpen && balanceDetails.content}
      </div>}
    </div>
  );
}
