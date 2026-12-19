"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A results heading that takes focus when it appears, so keyboard and screen-reader users land on it. */
export function FocusHeading({ id, children, className }: { id: string; children: ReactNode; className: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <h2 id={id} ref={ref} tabIndex={-1} className={className}>
      {children}
    </h2>
  );
}
