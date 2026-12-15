"use client";

import { useEffect } from "react";

/**
 * Scroll and pointer effects. Nothing waits for them to be seen: a capture of the whole page, which never scrolls,
 * shows every section.
 */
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
    // The thread plays its messages once it scrolls into view, starting from what is already there.
    document.querySelectorAll<HTMLElement>(".thread").forEach((thread) => observer.observe(thread));
    return () => {
      controller.abort();
      observer.disconnect();
    };
  }, []);
  return null;
}
