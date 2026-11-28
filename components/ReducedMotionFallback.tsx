'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { MOTION } from '../lib/motion/constants';

// Requires: const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }
type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface ReplyBottleProps { id: string; status: BottleStatus; note: string; reply: BottleReply | null; href?: string; autoPlay?: boolean }

// Provides: function ReducedMotionFallback(props: ReplyBottleProps): JSX.Element
export function ReducedMotionFallback(props: ReplyBottleProps): JSX.Element {
  return (
    <section className="reply-shelf" aria-label="Replied bottle, reduced motion">
      <style>{`
        [data-testid="reply-bottle"]:focus-visible{outline:3px solid #0b3d91;outline-offset:2px}
        @keyframes shoreline-crossfade{from{opacity:0}to{opacity:1}}
        [data-testid="reply-bottle"][data-motion="reduced"]{animation:shoreline-crossfade 200ms linear}
      `}</style>
      <motion.button
        type="button"
        className="reply-card"
        data-testid="reply-bottle"
        data-state={props.status}
        data-motion="reduced"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: MOTION.reducedMs / 1000 }}
        style={{ transform: 'none' }}
      >
        <span className="cork" data-testid="cork" aria-hidden="true">▣ Cork</span>
        <svg data-testid="wet-ink" viewBox="0 0 2 2" width="2" height="2" aria-hidden="true">
          <path d="M0 1 L2 1" stroke="#1e40af" strokeDashoffset="0" />
        </svg>
        <span className="state-label" data-testid="state-label">↩ Replied — verified reply</span>
        <blockquote>{props.note}</blockquote>
        {props.reply !== null && (
          <div className="verified-reply" data-testid="verified-reply">
            <p data-testid="reply-text">{props.reply.text}</p>
            <p className="verified-username" data-testid="verified-username">
              Verified Pi username: {props.reply.authorUsername}
            </p>
          </div>
        )}
      </motion.button>
      {props.href !== undefined && (
        <Link data-testid="return-control" href={props.href}>Return to bottle</Link>
      )}
      <Link data-testid="return-control-shore" href="/shore">Return to shore</Link>
    </section>
  );
}
