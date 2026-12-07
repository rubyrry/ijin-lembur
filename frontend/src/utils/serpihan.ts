/**
 * Efek partikel serpihan ringan saat menghapus item/kartu.
 * Otomatis nonaktif bila user mengaktifkan prefers-reduced-motion.
 */
export function serpihanHapus(ev?: Event, jumlah = 10) {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const target = (ev?.currentTarget || ev?.target) as HTMLElement | null;
  const rect = target?.getBoundingClientRect?.();
  if (!rect || (!rect.width && !rect.height)) return;

  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const warna = ["#dc2626", "#ef4444", "#f87171", "#fca5a5", "#94a3b8"];

  for (let i = 0; i < jumlah; i++) {
    const p = document.createElement("span");
    const size = 4 + Math.random() * 4;
    const angle = (Math.PI * 2 * i) / jumlah + (Math.random() - 0.5) * 0.5;
    const dist = 18 + Math.random() * 28;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 6;
    const rot = (Math.random() - 0.5) * 180;

    p.style.cssText =
      `position:fixed;left:${cx}px;top:${cy}px;width:${size}px;height:${size}px;` +
      `border-radius:${i % 2 === 0 ? "999px" : "2px"};` +
      `background:${warna[i % warna.length]};pointer-events:none;z-index:9999;`;
    document.body.appendChild(p);

    const anim = p.animate(
      [
        { transform: "translate(-50%,-50%) scale(1) rotate(0deg)", opacity: 0.95 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.2) rotate(${rot}deg)`, opacity: 0 },
      ],
      { duration: 380 + Math.random() * 120, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
    );
    anim.onfinish = () => p.remove();
  }
}
