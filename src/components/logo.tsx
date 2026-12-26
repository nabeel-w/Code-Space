/** The wordmark: a prompt with a cursor. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`font-mono font-bold whitespace-nowrap ${className}`}>
      <span className="text-primary" aria-hidden>
        &gt;_
      </span>{" "}
      code-space
    </span>
  );
}
