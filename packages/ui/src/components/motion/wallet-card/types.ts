import type { ReactNode } from "react";

export type WalletAccount = {
  id: string;
  name: string;
  address?: string;
  avatar?: ReactNode;
};

export type WalletAction = {
  id: string;
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
};

export interface WalletCardProps {
  accounts: WalletAccount[];
  accountId?: string;
  defaultAccountId?: string;
  onAccountChange?: (id: string) => void;
  balance: number;
  balancePrefix?: string;
  balanceOnly?: boolean;
  showTools?: boolean;
  headerEnd?: ReactNode;
  actions?: WalletAction[];
  balanceDetails?: { openLabel: string; closeLabel: string; content: ReactNode; defaultOpen?: boolean };
  balanceClassName?: string;
  /** Initial balance change shown in the pill before any live change. */
  defaultChange?: number;
  /** Start with the balance hidden behind dots. */
  defaultBalanceHidden?: boolean;
  onSend?: () => void;
  onDeposit?: () => void;
  onSwap?: () => void;
  onBuy?: () => void;
  searchPlaceholder?: string;
  /** Recent searches shown in the expanded search panel. */
  searchRecent?: string[];
  onSearchChange?: (value: string) => void;
  onSearchSubmit?: (value: string) => void;
  /** Show an unread pulse on the notifications bell. */
  hasNotifications?: boolean;
  onNotifications?: () => void;
  className?: string;
}
