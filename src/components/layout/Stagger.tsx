"use client";

import { Children, Fragment, isValidElement, useState } from "react";
import * as m from "motion/react-m";

const MOTION = { div: m.div, li: m.li, tr: m.tr } as const;
type Tag = keyof typeof MOTION;

/**
 * Staggered fade-up for the first `limit` children. Never adds a wrapper
 * element in `ul`/`tbody` modes: the child itself is animated, so callers
 * must pass `<li>` (as="ul") or `<tr>` (as="tbody") element children.
 * In `div` mode, children are wrapped in an `m.div`.
 */
export function Stagger({
  children,
  limit = 12,
  step = 0.03,
  as = "div",
  className,
}: {
  children?: React.ReactNode;
  limit?: number;
  step?: number;
  as?: "div" | "ul" | "tbody";
  className?: string;
}) {
  // Only items present on first render animate in; later additions render plain.
  const [initialCount] = useState(() => Children.count(children));
  const Wrapper = as;

  return (
    <Wrapper className={className}>
      {Children.toArray(children).map((child, i) => {
        // toArray assigns stable keys to elements; primitives need a Fragment key.
        if (!isValidElement(child)) return <Fragment key={i}>{child}</Fragment>;
        if (i >= limit) return child;
        const motionProps = {
          "data-stagger": "",
          initial: i < initialCount ? { opacity: 0, y: 8 } : false,
          animate: { opacity: 1, y: 0 },
          transition: { delay: i * step, duration: 0.25 },
        };
        if (as === "div") {
          return (
            <m.div key={child.key ?? i} {...motionProps}>
              {child}
            </m.div>
          );
        }
        const tag: Tag = as === "ul" ? "li" : "tr";
        if (child.type === tag) {
          const Item = MOTION[tag] as React.ElementType;
          const { children: inner, ...rest } = child.props as Record<string, unknown> & { children?: React.ReactNode };
          return (
            <Item key={child.key ?? i} {...rest} {...motionProps}>
              {inner}
            </Item>
          );
        }
        return child;
      })}
    </Wrapper>
  );
}
