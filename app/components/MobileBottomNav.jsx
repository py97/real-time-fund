'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, LayoutGroup, useReducedMotion, AnimatePresence } from 'framer-motion';
import { Home, User, TrendingUp, Globe } from 'lucide-react';
import { useLiquidGlass } from './LiquidGlass';

const TABS = [
  { id: 'home', label: '首页', Icon: Home },
  { id: 'market', label: '行情', Icon: TrendingUp },
  { id: 'us', label: '美股', Icon: Globe },
  { id: 'mine', label: '我的', Icon: User }
];

export default function MobileBottomNav({ value, onChange, hidden }) {
  const [mounted, setMounted] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => setMounted(true), []);

  // 液态玻璃：底栏滚动时对下层内容产生真实折射（Safari/Chrome 均走 backdrop-filter url()）
  useLiquidGlass('.mobile-bottom-nav-bar', {
    radius: 30,
    strength: 16,
    blur: 9,
    saturate: 190,
    brightness: 1.05,
    deps: [mounted, hidden]
  });

  if (!mounted || typeof document === 'undefined') return null;

  const spring = reduceMotion ? { duration: 0.2 } : { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 };

  const tapSpring = reduceMotion ? { duration: 0.15 } : { type: 'spring', stiffness: 600, damping: 32 };

  const slideVariants = {
    visible: {
      y: 0,
      opacity: 1,
      transition: reduceMotion ? { duration: 0.2 } : { type: 'spring', stiffness: 300, damping: 30 }
    },
    hidden: {
      y: '120%',
      opacity: 0,
      transition: reduceMotion ? { duration: 0.2 } : { type: 'spring', stiffness: 300, damping: 30 }
    }
  };

  const node = (
    <AnimatePresence>
      {!hidden && (
        <motion.div
          className="mobile-bottom-nav-shell"
          initial="hidden"
          animate="visible"
          exit="hidden"
          variants={slideVariants}
        >
          <LayoutGroup id="mobile-tab-bar">
            <nav className="mobile-bottom-nav-bar" role="navigation" aria-label="主导航">
              <div className="mobile-bottom-nav-track">
                {TABS.map(({ id, label, Icon }) => {
                  const active = value === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`mobile-bottom-nav-tab ${active ? 'is-active' : ''}`}
                      onClick={() => onChange(id)}
                      aria-current={active ? 'page' : undefined}
                    >
                      {active && (
                        <motion.div
                          layoutId="mobile-tab-ios-pill"
                          className="mobile-bottom-nav-pill"
                          transition={spring}
                          initial={false}
                        />
                      )}
                      <span className="mobile-bottom-nav-tab-inner">
                        <span className="mobile-bottom-nav-icon-wrap">
                          <Icon className="mobile-bottom-nav-icon" aria-hidden strokeWidth={2} />
                        </span>
                        <motion.span
                          className="mobile-bottom-nav-label"
                          animate={{
                            opacity: active ? 1 : 0.5,
                            fontWeight: active ? 600 : 500
                          }}
                          transition={tapSpring}
                        >
                          {label}
                        </motion.span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </LayoutGroup>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(node, document.body);
}
