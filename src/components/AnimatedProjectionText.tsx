import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion, Variants } from 'motion/react';
import {
  DEFAULT_TEXT_ANIMATION,
  PresentationTextAnimationConfig,
  TextAnimationEasing,
  TextAnimationEffect,
  normalizeTextAnimationConfig
} from '../utils/presentationUtils';

const EASING_CURVES: Record<TextAnimationEasing, [number, number, number, number]> = {
  smooth: [0.22, 1, 0.36, 1],
  balanced: [0.16, 1, 0.3, 1],
  snappy: [0.2, 0.9, 0.2, 1]
};

function getEffectState(effect: TextAnimationEffect, phase: 'enter' | 'exit') {
  switch (effect) {
    case 'none':
      return { opacity: 1, x: 0, y: 0, scale: 1, filter: 'blur(0px)' };
    case 'fade':
      return { opacity: 0, x: 0, y: 0, scale: 1, filter: 'blur(0px)' };
    case 'slideUp':
      return phase === 'enter'
        ? { opacity: 0, x: 0, y: 14, scale: 1, filter: 'blur(0px)' }
        : { opacity: 0, x: 0, y: -14, scale: 1, filter: 'blur(0px)' };
    case 'slideDown':
      return phase === 'enter'
        ? { opacity: 0, x: 0, y: -14, scale: 1, filter: 'blur(0px)' }
        : { opacity: 0, x: 0, y: 14, scale: 1, filter: 'blur(0px)' };
    case 'blur':
      return {
        opacity: 0,
        x: 0,
        y: phase === 'enter' ? 6 : -4,
        scale: 1,
        filter: 'blur(7px)'
      };
    case 'zoom':
      return {
        opacity: 0,
        x: 0,
        y: 0,
        scale: phase === 'enter' ? 0.86 : 1.08,
        filter: 'blur(0px)'
      };
    case 'rise':
      return {
        opacity: 0,
        x: 0,
        y: phase === 'enter' ? 18 : -10,
        scale: phase === 'enter' ? 0.94 : 0.96,
        filter: 'blur(0px)'
      };
  }
}

const REST_STATE = { opacity: 1, x: 0, y: 0, scale: 1, filter: 'blur(0px)' };

const TextAnimationSessionContext = createContext<{ skipEnter: boolean }>({ skipEnter: false });

function useEffectiveReducedMotion(): boolean {
  const prefersReduced = useReducedMotion();
  const manualReduced =
    typeof document !== 'undefined' && document.documentElement.classList.contains('reduce-motion');
  return Boolean(prefersReduced || manualReduced);
}

export interface AnimatedProjectionSlideProps {
  children: React.ReactNode;
  animation?: PresentationTextAnimationConfig;
  className?: string;
  contentKey?: string;
}

/**
 * Container orchestrating enter/exit transitions for an entire slide inside AnimatePresence.
 * In `textBoundaryOnly` mode, keeps a mounted session static across slide/song changes (`skipEnter`)
 * while preserving `exit` variants for when text disappears (Fond seul, Noir, fin).
 */
export const AnimatedProjectionSlide: React.FC<AnimatedProjectionSlideProps> = ({
  children,
  animation,
  className,
  contentKey
}) => {
  const reduced = useEffectiveReducedMotion();
  const cfg = useMemo(() => normalizeTextAnimationConfig(animation || DEFAULT_TEXT_ANIMATION), [animation]);
  const [initialContentKey] = useState(() => contentKey);
  const [hasChangedContent, setHasChangedContent] = useState(false);

  useEffect(() => {
    if (
      cfg.triggerMode === 'textBoundaryOnly' &&
      contentKey &&
      initialContentKey &&
      contentKey !== initialContentKey
    ) {
      setHasChangedContent(true);
    }
  }, [cfg.triggerMode, contentKey, initialContentKey]);

  const skipEnter =
    cfg.triggerMode === 'textBoundaryOnly' &&
    (hasChangedContent || Boolean(contentKey && initialContentKey && contentKey !== initialContentKey));

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  const isBlock = cfg.granularity === 'block';
  const curve = EASING_CURVES[cfg.easing];

  const variants: Variants = isBlock
    ? {
        initial: skipEnter ? REST_STATE : getEffectState(cfg.enterEffect, 'enter'),
        animate: skipEnter
          ? REST_STATE
          : {
              ...REST_STATE,
              transition: {
                duration: cfg.enterEffect === 'none' ? 0 : cfg.enterDurationMs / 1000,
                ease: curve
              }
            },
        exit: {
          ...getEffectState(cfg.exitEffect, 'exit'),
          transition: {
            duration: cfg.exitEffect === 'none' ? 0 : cfg.exitDurationMs / 1000,
            ease: curve
          }
        }
      }
    : {
        initial: { opacity: 1 },
        animate: {
          opacity: 1,
          transition: { when: 'beforeChildren' }
        },
        exit: {
          opacity: 1,
          transition: { when: 'afterChildren' }
        }
      };

  return (
    <TextAnimationSessionContext.Provider value={{ skipEnter }}>
      <motion.div
        variants={variants}
        initial="initial"
        animate="animate"
        exit="exit"
        className={className}
      >
        {children}
      </motion.div>
    </TextAnimationSessionContext.Provider>
  );
};

export interface AnimatedTextLinesProps {
  lines: string[];
  animation?: PresentationTextAnimationConfig;
  lineClassName?: string;
  lineStyle?: React.CSSProperties;
  containerClassName?: string;
  staggerOffset?: number;
}

/**
 * Renders one or more lines of lyrics/scripture with configurable granularity
 * (`letter`, `word`, `line`, `block`) and independent enter/exit micro-animations.
 * Preserves word boundaries when splitting by character so words never break mid-word.
 */
export const AnimatedTextLines: React.FC<AnimatedTextLinesProps> = ({
  lines,
  animation,
  lineClassName = '',
  lineStyle,
  containerClassName,
  staggerOffset = 0
}) => {
  const reduced = useEffectiveReducedMotion();
  const { skipEnter } = useContext(TextAnimationSessionContext);
  const cfg = useMemo(() => normalizeTextAnimationConfig(animation || DEFAULT_TEXT_ANIMATION), [animation]);

  const parsedLines = useMemo(() => {
    return lines.map((line) => {
      // Split into alternating word and whitespace tokens to preserve spacing & line-wrap rules
      const tokens = line.split(/(\s+)/);
      return tokens;
    });
  }, [lines]);

  // Count total animated units across all lines to cap stagger spread on long passages
  const totalUnits = useMemo(() => {
    if (cfg.granularity === 'block') return 1;
    if (cfg.granularity === 'line') return lines.length;
    if (cfg.granularity === 'word') {
      return parsedLines.reduce((acc, tokens) => acc + tokens.filter((t) => t.trim().length > 0).length, 0);
    }
    // letter
    return parsedLines.reduce(
      (acc, tokens) =>
        acc +
        tokens
          .filter((t) => t.trim().length > 0)
          .reduce((wAcc, word) => wAcc + Array.from(word).length, 0),
      0
    );
  }, [cfg.granularity, lines.length, parsedLines]);

  if (reduced || cfg.granularity === 'block') {
    const content = lines.map((line, idx) => (
      <p key={idx} className={lineClassName} style={lineStyle}>
        {line}
      </p>
    ));
    return containerClassName ? <div className={containerClassName}>{content}</div> : <>{content}</>;
  }

  const curve = EASING_CURVES[cfg.easing];
  const rawStaggerSec = cfg.staggerMs / 1000;
  const maxSpreadEnter = cfg.granularity === 'letter' ? 0.72 : cfg.granularity === 'word' ? 0.6 : 0.45;
  const maxSpreadExit = 0.32;

  const enterStep = totalUnits > 1 ? Math.min(rawStaggerSec, maxSpreadEnter / (totalUnits - 1)) : 0;
  const exitStep =
    cfg.exitEffect === 'none'
      ? 0
      : totalUnits > 1
      ? Math.min(rawStaggerSec * 0.55, maxSpreadExit / (totalUnits - 1))
      : 0;

  const buildUnitVariants = (unitIdx: number): Variants => {
    const idx = staggerOffset + unitIdx;
    return {
      initial: skipEnter ? REST_STATE : getEffectState(cfg.enterEffect, 'enter'),
      animate: skipEnter
        ? REST_STATE
        : {
            ...REST_STATE,
            transition: {
              duration: cfg.enterEffect === 'none' ? 0 : cfg.enterDurationMs / 1000,
              delay: cfg.enterEffect === 'none' ? 0 : idx * enterStep,
              ease: curve
            }
          },
      exit: {
        ...getEffectState(cfg.exitEffect, 'exit'),
        transition: {
          duration: cfg.exitEffect === 'none' ? 0 : cfg.exitDurationMs / 1000,
          delay: idx * exitStep,
          ease: curve
        }
      }
    };
  };

  if (cfg.granularity === 'line') {
    const content = lines.map((line, idx) => (
      <motion.p
        key={idx}
        variants={buildUnitVariants(idx)}
        className={lineClassName}
        style={lineStyle}
      >
        {line}
      </motion.p>
    ));
    return containerClassName ? <div className={containerClassName}>{content}</div> : <>{content}</>;
  }

  let runningUnitIdx = 0;

  const content = parsedLines.map((tokens, lineIdx) => (
    <p key={lineIdx} className={lineClassName} style={lineStyle}>
      {tokens.map((token, tIdx) => {
        if (!token) return null;
        if (/^\s+$/.test(token)) {
          return <React.Fragment key={`sp-${lineIdx}-${tIdx}`}>{token}</React.Fragment>;
        }

        if (cfg.granularity === 'word') {
          const unitIdx = runningUnitIdx++;
          return (
            <motion.span
              key={`w-${lineIdx}-${tIdx}`}
              variants={buildUnitVariants(unitIdx)}
              className="inline-block"
            >
              {token}
            </motion.span>
          );
        }

        // Granularity: 'letter' — keep word wrapped in whitespace-nowrap so lines never break mid-word
        const chars = Array.from(token);
        return (
          <span key={`word-${lineIdx}-${tIdx}`} className="inline-block whitespace-nowrap">
            {chars.map((char, cIdx) => {
              const unitIdx = runningUnitIdx++;
              return (
                <motion.span
                  key={`c-${lineIdx}-${tIdx}-${cIdx}`}
                  variants={buildUnitVariants(unitIdx)}
                  className="inline-block"
                >
                  {char}
                </motion.span>
              );
            })}
          </span>
        );
      })}
    </p>
  ));

  return containerClassName ? <div className={containerClassName}>{content}</div> : <>{content}</>;
};
