import gsap from "gsap";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";

gsap.registerPlugin(MotionPathPlugin);

export type TaskFlight = { id: string; text: string; source: DOMRect };

function decoration(parent: HTMLElement, className: string) {
  const el = document.createElement("span");
  el.className = className;
  el.setAttribute("aria-hidden", "true");
  parent.append(el);
  return el;
}

export function flyTask(list: HTMLElement, { source, text }: TaskFlight) {
  const row = list.lastElementChild as HTMLElement;
  const card = list.closest<HTMLElement>(".task-card")!;
  const title = row.querySelector<HTMLElement>(".truncate")!;
  const hint = card.closest(".board")?.querySelector(".hint");

  // Measure the final layout, then visually slide the previous rows out of the way.
  const before = list.scrollTop;
  list.scrollTop = list.scrollHeight;
  const shift = list.scrollTop - before;
  const target = title.getBoundingClientRect();
  const bounds = row.getBoundingClientRect();
  const frame = card.getBoundingClientRect();
  // Bound the number of animated rows even when scrolled far back in a long list.
  const travel = Math.min(shift, list.clientHeight);
  const count = Math.ceil((list.clientHeight + travel) / bounds.height);
  const moving = travel > 0 ? Array.from(list.children).slice(-count, -1) : [];

  const pill = decoration(document.body, "task-flight");
  pill.dir = "auto";
  pill.textContent = text;
  pill.style.maxWidth = Math.min(source.width + 26, bounds.right - target.left + 13) + "px";
  const space = decoration(card, "task-space");
  Object.assign(space.style, {
    left: bounds.left - frame.left - card.clientLeft + "px",
    top: bounds.top - frame.top - card.clientTop + 3 + "px",
    width: bounds.width + "px", height: bounds.height - 6 + "px",
  });
  const glow = decoration(card, "task-glow");

  // Document coordinates keep the path attached to the list during mobile scrolling.
  const start = { x: source.left - 13, y: source.top + source.height / 2 - 18 + scrollY };
  const end = { x: target.left - 13, y: target.top + target.height / 2 - 18 + scrollY };
  const distance = end.y - start.y;
  const bend = Math.min(innerWidth - pill.offsetWidth - 14, end.x + Math.min(96, distance * .31));
  const arc = { x: bend, y: start.y + distance * .42 };
  const duration = gsap.utils.clamp(.58, .82, .48 + distance * .00065);
  const rail = document.querySelector(".rail")?.getBoundingClientRect();
  const bottom = rail && rail.width > rail.height ? rail.top : innerHeight;
  if (bounds.bottom + 14 > bottom) {
    window.scrollBy({ top: bounds.bottom + 14 - bottom, behavior: "smooth" });
  }

  function removeLayers() {
    pill.remove();
    space.remove();
    glow.remove();
  }
  const ctx = gsap.context(() => {
    const tl = gsap.timeline({ onComplete: removeLayers });
    gsap.set(pill, { ...start, opacity: 0, scale: .93 });
    gsap.set(row, { autoAlpha: 0, y: -4 });
    if (hint) {
      tl.fromTo(hint, { opacity: 0 }, {
        opacity: 1, duration: .18, clearProps: "opacity",
      }, duration * .36);
    }
    if (moving.length) {
      tl.fromTo(moving, { y: travel }, {
        y: 0, duration: .36, ease: "power2.inOut", clearProps: "transform",
      }, .08);
    }
    tl.to(pill, { opacity: 1, scale: 1, duration: .1, ease: "power2.out" }, 0)
      .to(pill, {
        motionPath: { path: [start, arc, end], curviness: 1.3 },
        duration, ease: "power2.inOut",
      }, 0)
      .fromTo(space, { scaleY: 0, opacity: 0 }, {
        scaleY: 1, opacity: 1, duration: .34, ease: "power2.inOut",
      }, duration - .45)
      .addLabel("land", duration - .06)
      .to(pill, { opacity: 0, scale: .99, duration: .12 }, "land")
      .to(row, {
        autoAlpha: 1, y: 0, duration: .23, ease: "power3.out",
        clearProps: "opacity,visibility,transform",
      }, "land")
      .to(glow, { opacity: 1, duration: .15, ease: "sine.out" }, "land")
      .to([space, glow], { opacity: 0, duration: .5, ease: "power2.out" });
  }, card);
  return () => {
    if (glow.parentNode) ctx.revert();
    removeLayers();
  };
}
