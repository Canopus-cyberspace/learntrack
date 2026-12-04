export default function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 px-1">
      <span className="typing-dot" style={{ animationDelay: '0ms' }} />
      <span className="typing-dot" style={{ animationDelay: '200ms' }} />
      <span className="typing-dot" style={{ animationDelay: '400ms' }} />
    </span>
  )
}
