// ✓ = sent, ✓✓ = seen by the recipient. Colour is left to the caller via className.
export default function SeenTicks({ seen, className = '' }) {
  return (
    <span
      className={`inline-flex items-center ${className}`}
      role="img"
      aria-label={seen ? 'Seen' : 'Sent'}
      title={seen ? 'Seen' : 'Sent'}
      data-testid={seen ? 'message-seen' : 'message-sent'}
    >
      <svg viewBox="0 0 18 12" width="16" height="11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {seen ? (
          <>
            <path d="M1 6.5 4.5 10 11 2" />
            <path d="M7.5 9.5 8 10l6.5-8" />
          </>
        ) : (
          <path d="M4 6.5 7.5 10 14 2" />
        )}
      </svg>
    </span>
  );
}
