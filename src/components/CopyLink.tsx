import { useId, useRef, useState } from 'react'

/** A link with a Copy button. On plain http, where browsers block copying, it selects the link instead. */
export function CopyLink({ label, url, hint }: { label: string; url: string; hint: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState('')
  const id = useId()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setStatus('Copied')
    } catch {
      inputRef.current?.focus()
      inputRef.current?.select()
      setStatus('Selected: now copy it')
    }
  }

  return (
    <div className="copy-link">
      <label htmlFor={id}>{label}</label>
      <div className="copy-row">
        <input id={id} ref={inputRef} type="text" readOnly value={url} onFocus={(e) => e.target.select()} />
        <button type="button" onClick={() => void copy()} aria-label={`Copy the ${label.toLowerCase()}`}>
          Copy
        </button>
      </div>
      <p className="muted small">
        {hint} <strong role="status">{status}</strong>
      </p>
    </div>
  )
}
