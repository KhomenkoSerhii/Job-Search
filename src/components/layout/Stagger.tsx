"use client";

import { useState } from "react";
import * as m from "motion/react-m";

const MOTION = { div: m.div, ul: m.li, tbody: m.tr } as const;
const PLAIN = { div: "div", ul: "li", tbody: "tr" } as const;

export function Stagger({
  children,
  limit = 12,
  step = 0.03,
  as = "div",
  className,
}: {
  children: React.ReactNode[];
  limit?: number;
  step?: number;
  as?: "div" | "ul" | "tbody";
  className?: string;
}) {
  // Only items present on first render animate in; later additions render plain.
  const [initialCount] = useState(children.length);
  const Item = MOTION[as];
  const Plain = PLAIN[as];
  const Wrapper = as;

  return (
    <Wrapper className={className}>
      {children.map((child, i) => {
        const key = (child as { key?: React.Key | null } | null)?.key ?? i;
        return i < limit ? (
          <Item
            key={key}
            data-stagger=""
            initial={i < initialCount ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * step, duration: 0.25 }}
          >
            {child}
          </Item>
        ) : (
          <Plain key={key}>{child}</Plain>
        );
      })}
    </Wrapper>
  );
}
