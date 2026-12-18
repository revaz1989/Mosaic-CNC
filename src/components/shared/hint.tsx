"use client";
import {
  cloneElement,
  useId,
  useState,
  useEffect,
  useRef,
  type ReactElement,
} from "react";
import { createPortal } from "react-dom";

export function Hint({
  text,
  children,
}: {
  text: string;
  children: ReactElement<{ "aria-describedby"?: string }>;
}) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    above: boolean;
  } | null>(null);
  function show() {
    const box = root.current?.getBoundingClientRect();
    if (!box) return;
    const half = Math.min(122, window.innerWidth / 2 - 12);
    const above = box.top > 122;
    setPosition({
      left: Math.max(
        half + 10,
        Math.min(window.innerWidth - half - 10, box.left + box.width / 2),
      ),
      top: above ? box.top - 8 : box.bottom + 8,
      above,
    });
  }
  useEffect(() => {
    if (!position) return;
    const hide = () => setPosition(null);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [position]);
  return (
    <span
      className="inline-flex"
      ref={root}
      onMouseEnter={show}
      onMouseLeave={() => setPosition(null)}
      onFocus={show}
      onBlur={() => setPosition(null)}
      onClick={() => setPosition(null)}
    >
      {cloneElement(children, { "aria-describedby": id })}
      {position ? (
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={{
              left: position.left,
              top: position.top,
              transform: position.above
                ? "translate(-50%,-100%)"
                : "translateX(-50%)",
            }}
            className="pointer-events-none fixed z-[100] w-[244px] max-w-[calc(100vw-24px)] rounded-lg bg-[#173e37] px-3 py-2 text-center text-xs font-medium leading-relaxed text-white shadow-lg print:hidden"
          >
            {text}
          </span>,
          document.body,
        )
      ) : (
        <span id={id} className="sr-only">
          {text}
        </span>
      )}
    </span>
  );
}
