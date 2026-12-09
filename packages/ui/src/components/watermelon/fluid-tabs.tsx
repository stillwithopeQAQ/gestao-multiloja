'use client';

import { useId, useState, type ReactNode, type FC } from 'react';
import { motion } from 'motion/react';
import { BiSolidPieChartAlt2 } from 'react-icons/bi';
import { FaInbox, FaLandmark } from 'react-icons/fa';

export interface TabItem {
  id: string;
  label: string;
  icon: ReactNode;
}

interface FluidTabsProps {
  tabs?: TabItem[];
  defaultActive?: string;
  active?: string;
  onChange?: (id: string) => void;
  label?: string;
}

const DEFAULT_TABS: TabItem[] = [
  { id: 'accounts', label: 'Accounts', icon: <FaLandmark size={22} /> },
  { id: 'deposits', label: 'Deposits', icon: <FaInbox size={22} /> },
  { id: 'funds', label: 'Funds', icon: <BiSolidPieChartAlt2 size={22} /> },
];

export const FluidTabs: FC<FluidTabsProps> = ({
  tabs = DEFAULT_TABS,
  defaultActive = tabs[0]?.id,
  active: controlledActive,
  onChange,
  label,
}) => {
  const [internalActive, setActive] = useState(defaultActive);
  const active = controlledActive ?? internalActive;
  const pillId = useId();

  const handleChange = (id: string) => {
    if (controlledActive === undefined) setActive(id);
    onChange?.(id);
  };

  return (
    <div role="group" aria-label={label} className="theme-injected border-border bg-background relative inline-flex max-w-full items-center gap-1 rounded-lg border-[1.6px] px-1 py-1 transition-colors sm:gap-2">
      {tabs.map((tab) => {
        const isActive = active === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => handleChange(tab.id)}
            className="group relative rounded-lg px-2.5 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 sm:py-2.5"
          >
            {isActive && (
              <motion.div
                layoutId={pillId}
                transition={{
                  type: 'spring',
                  stiffness: 280,
                  damping: 25,
                  mass: 0.8,
                }}
                className="border-border bg-foreground absolute inset-0 rounded-lg border shadow-xs"
              />
            )}

            <motion.div
              initial={false}
              transition={{
                duration: 0.3,
                ease: 'easeOut',
              }}
              animate={{
                filter: isActive
                  ? ['blur(0px)', 'blur(4px)', 'blur(0px)']
                  : 'blur(0px)',
              }}
              className={`relative z-10 flex items-center gap-1.5 transition-colors duration-200 sm:gap-3 ${
                isActive
                  ? 'text-muted font-bold'
                  : 'text-muted-foreground hover:text-foreground font-semibold'
              }`}
            >
              <motion.div
                animate={{ scale: isActive ? 1.03 : 1 }}
                transition={{
                  scale: { type: 'spring', stiffness: 300, damping: 15 },
                }}
                className="flex shrink-0 items-center justify-center"
              >
                {tab.icon}
              </motion.div>

              <span className="text-sm tracking-tight whitespace-nowrap sm:text-base">
                {tab.label}
              </span>
            </motion.div>
          </button>
        );
      })}
    </div>
  );
};
