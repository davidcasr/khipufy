"use client";

import { useEffect } from "react";

const REVEALED = ".head, .prob, .lay, .bento, .faq";

/** Scroll and pointer effects. The page is complete and readable without them. */
export function Effects() {
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const nav = document.querySelector("nav");
    const onScroll = () => nav?.classList.toggle("solid", window.scrollY > 20);
    addEventListener("scroll", onScroll, { passive: true, signal });
    onScroll();

    document.querySelectorAll<HTMLElement>(".cell").forEach((cell) =>
      cell.addEventListener(
        "pointermove",
        (event) => {
          const box = cell.getBoundingClientRect();
          cell.style.setProperty("--mx", `${event.clientX - box.left}px`);
          cell.style.setProperty("--my", `${event.clientY - box.top}px`);
        },
        { signal },
      ),
    );

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.12 },
    );
    const items = document.querySelectorAll<HTMLElement>(`${REVEALED.split(", ").map((s) => `section ${s}`)}, .thread`);
    items.forEach((item) => {
      // What is already on screen stays put: hiding it now would make it blink.
      if (item.getBoundingClientRect().top > innerHeight) item.classList.add("reveal");
      observer.observe(item);
    });
    return () => {
      controller.abort();
      observer.disconnect();
    };
  }, []);
  return null;
}
