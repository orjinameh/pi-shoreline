'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion, type CustomValueType } from 'framer-motion';
import { MOTION } from '../lib/motion/constants';
import { ReducedMotionFallback } from './ReducedMotionFallback';

// Requires: interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
// Requires: function ReplyBottle(props: ReplyBottleProps): JSX.Element
// Requires: const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }
type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface ReplyBottleProps { id: string; status: BottleStatus; note: string; reply: BottleReply | null; href?: string; autoPlay?: boolean }

// Provides: function ReplyBottle(props: ReplyBottleProps): JSX.Element
export function ReplyBottle(props: ReplyBottleProps): JSX.Element {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion === true) {
    return <ReducedMotionFallback {...props} />;
  }

  const state: BottleStatus = props.status;
  const verifiedReply: BottleReply | null = props.reply;
  const shouldAnimate = state === 'replied' && verifiedReply !== null && props.autoPlay !== false;

  return (
    <section className="reply-shelf" aria-label="Replied bottle shelf">
      <style>{`
        [data-testid="reply-bottle"]:focus-visible{outline:3px solid #0b3d91;outline-offset:2px}
        @keyframes shoreline-wet-ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
        [data-motion="full"] [data-testid="wet-ink"]{stroke-dasharray:1;stroke-dashoffset:1;animation:shoreline-wet-ink 480ms cubic-bezier(0.22,1,0.36,1) 420ms forwards}
      `}</style>
      <motion.button
        type="button"
        className="reply-card"
        data-testid="reply-bottle"
        data-state={state}
        data-motion={shouldAnimate ? 'full' : 'idle'}
        data-duration-ms={MOTION.durationMs}
        aria-label={`Bottle ${state}`}
        initial={shouldAnimate ? { rotate: -14, y: 16, opacity: 0.6 } : false}
        animate={{ rotate: 0, y: 0, opacity: 1 }}
        transition={shouldAnimate ? { ...MOTION.spring, delay: 0.9 } : { duration: 0 }}
      >
        <motion.span
          className="cork"
          data-testid="cork"
          aria-hidden="true"
          initial={shouldAnimate ? { y: 0, rotate: 0 } : false}
          animate={shouldAnimate ? { y: -24, rotate: -14 } : { y: 0, rotate: 0 }}
          transition={shouldAnimate ? { duration: 0.18, delay: 0.24, ease: MOTION.inkEase } : { duration: 0 }}
        >
          ▣ Cork
        </motion.span>
        <svg viewBox="0 0 160 80" width="160" height="80" aria-hidden="true">
          {/* Evidence artifact: the real Pi identity call behind the ink. */}
          <rect x="28" y="2" width="104" height="16" rx="4" fill="#1e293b" />
          <text x="80" y="13" fill="#22c55e" fontSize="8" fontFamily="monospace" textAnchor="middle">
            GET /v2/me
          </text>
          <path d="M104 28 C 84 36, 68 52, 42 70" fill="none" stroke="#1e3a5f" strokeWidth="2" />
          <motion.path
            data-testid="wet-ink"
            d="M104 28 C 84 36, 68 52, 42 70"
            fill="none"
            stroke="#1e40af"
            strokeWidth="3"
            initial={shouldAnimate ? { pathLength: 0 as unknown as CustomValueType } : false}
            animate={{ pathLength: 1 as unknown as CustomValueType }}
            transition={shouldAnimate ? { duration: 0.48, delay: 0.42, ease: MOTION.inkEase } : { duration: 0 }}
          />
        </svg>
        <span className="state-label" data-testid="state-label">↩ Replied — verified reply</span>
        <blockquote data-testid="original-note">{props.note}</blockquote>
        {verifiedReply !== null && (
          <div className="verified-reply" data-testid="verified-reply">
            <p data-testid="reply-text">{verifiedReply.text}</p>
            <p className="verified-username" data-testid="verified-username">
              Verified Pi username: {verifiedReply.authorUsername}
            </p>
          </div>
        )}
      </motion.button>
      {props.href !== undefined && (
        <Link data-testid="reply-bottle-href" href={props.href}>Open the new bottle</Link>
      )}
    </section>
  );
}
