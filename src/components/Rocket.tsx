/**
 * The launch mark: the rocket from Soft UI Dashboard, recoloured to the Quick
 * Ads palette. The source art is white with violet accents, so a single hue
 * rotation turns the accents brand orange while the white body, fins and
 * shading stay untouched.
 */
export default function Rocket({ className }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center ${className ?? ''}`}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-[68%] w-[68%] rounded-full bg-[radial-gradient(circle,rgba(242,102,27,0.3),transparent_70%)] blur-2xl"
      />
      <img
        src="/illustrations/rocket.png"
        alt="A rocket lifting off"
        className="rocket-float relative w-full max-w-[320px] select-none object-contain drop-shadow-[0_28px_38px_rgba(242,102,27,0.2)] [filter:hue-rotate(85deg)_saturate(1.15)]"
      />
    </div>
  );
}
