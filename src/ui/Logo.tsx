/** musved yazı logosu: "u" harfinin üstünde mor yay. Geçici; ileride gerçek logo ile değişecek. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={"et-logo " + className} aria-label="musved" role="img">
      <span aria-hidden="true">
        m<span className="et-logo__u">u</span>sved
      </span>
    </span>
  );
}
