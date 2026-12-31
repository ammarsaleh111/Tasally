'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Modal from '@/components/Modal';
import BadgeCard from '@/components/BadgeCard';
import BadgesProgressWidget from '@/components/BadgesProgressWidget';
import { buildBadgeViewModel } from '@/utils/badgesUtils';
import { getProfile } from '@/utils/profileManager';

const BadgesDrawer = ({ isOpen, onClose }) => {
  const [badges, setBadges] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    const profile = getProfile();
    queueMicrotask(() => {
      setBadges(buildBadgeViewModel(profile));
    });
  }, [isOpen]);

  const recentEarned = useMemo(
    () =>
      badges
        .filter((badge) => badge.earned)
        .sort((a, b) => new Date(b.earnedAt || 0).getTime() - new Date(a.earnedAt || 0).getTime())
        .slice(0, 3),
    [badges]
  );

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Your badges" size="md">
          <div className="mt-4">
            <BadgesProgressWidget variant="compact" />
          </div>

          <div className="mt-5">
            <h4 className="text-sm font-semibold text-foreground mb-2">Recent badges</h4>
            {recentEarned.length ? (
              <div className="flex flex-col gap-2">
                {recentEarned.map((badge) => (
                  <BadgeCard key={badge.id} badge={badge} compact showProgress={false} />
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Play a game to start earning badges.</p>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <Link
              href="/badges"
              className="w-full text-center px-4 py-2 rounded-full bg-[hsl(var(--badge-new))] text-foreground font-semibold hover:opacity-90 transition"
            >
              View all badges
            </Link>
            <button
              onClick={onClose}
              className="w-full px-4 py-2 rounded-full border border-border text-muted-foreground hover:text-foreground hover:bg-surface-hover transition"
            >
              Back to game
            </button>
          </div>
    </Modal>
  );
};

export default BadgesDrawer;
