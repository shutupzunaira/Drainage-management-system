/** Animated gradient mesh + caustic light + grain. Pure CSS transforms (GPU-friendly). */
export function Backdrop() {
  return (
    <>
      <div className="mesh-bg" aria-hidden>
        <div className="mesh-blob animate-drift" style={{ background: "var(--mesh-1)", left: "-5%", top: "-10%" }} />
        <div className="mesh-blob animate-drift-slow" style={{ background: "var(--mesh-2)", right: "-10%", top: "20%" }} />
        <div className="mesh-blob animate-drift" style={{ background: "var(--mesh-3)", left: "25%", bottom: "-25%", animationDelay: "-12s" }} />
      </div>
      <div className="caustics" aria-hidden />
      <div className="grain" aria-hidden />
    </>
  );
}
