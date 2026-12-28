document.querySelectorAll<HTMLElement>("[data-carousel]").forEach((section) => {
  const rail = section.querySelector<HTMLElement>(".track");
  if (!rail) return;
  const controls =
    section.querySelectorAll<HTMLButtonElement>("[data-direction]");
  function update() {
    for (const btn of controls)
      btn.disabled =
        btn.dataset.direction === "-1"
          ? rail!.scrollLeft < 2
          : rail!.scrollLeft + rail!.clientWidth >= rail!.scrollWidth - 2;
  }
  controls.forEach(
    (btn) =>
      (btn.onclick = () => {
        const move =
          rail.children[1]?.getBoundingClientRect().left -
          rail.children[0]?.getBoundingClientRect().left;
        if (move)
          rail.scrollBy({
            left: move * Number(btn.dataset.direction),
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "instant"
              : "smooth",
          });
      }),
  );
  rail.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(rail);
  update();
});
