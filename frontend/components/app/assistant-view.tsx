'use client'

import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai/ui'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { ArrowUp, Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ModeBadge } from '@/components/truvion/badges'
import { PageHeader } from '@/components/truvion/page'
import { useInvestigations } from '@/lib/store'
import type { Investigation } from '@/lib/types'

const SUGGESTIONS = [
  'Why was this classified the way it was?',
  'Which findings came from demo or unconfigured checks?',
  'What should I verify next before publishing?',
  'Summarise the evidence for an editor in three bullets.',
]

function buildContext(inv: Investigation) {
  const { previewUrl: _preview, ...rest } = inv
  return JSON.stringify(rest)
}

export function AssistantView() {
  const params = useSearchParams()
  const investigations = useInvestigations().filter((i) => i.status !== 'running')
  const [selectedId, setSelectedId] = useState(params.get('investigation') ?? '')
  const selected = investigations.find((i) => i.id === selectedId)
  const [input, setInput] = useState('')

  const { messages, sendMessage, status, error, setMessages } = useChat({
    transport: new DefaultChatTransport({ api: '/api/assistant' }),
  })
  const busy = status === 'submitted' || status === 'streaming'

  function send(text: string) {
    const t = text.trim()
    if (!t || busy) return
    void sendMessage({ text: t }, { body: { context: selected ? buildContext(selected) : '' } })
    setInput('')
  }

  return (
    <>
      <PageHeader
        title="Truvion Intelligence"
        description="Ask about an investigation. Answers are grounded in its report and state when evidence is missing."
        actions={
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value)
              setMessages([])
            }}
            className="h-9 max-w-xs rounded-md border border-input bg-card px-3 text-sm"
            aria-label="Investigation context"
          >
            <option value="">No investigation selected</option>
            {investigations.map((i) => (
              <option key={i.id} value={i.id}>
                {i.filename} ({i.mode})
              </option>
            ))}
          </select>
        }
      />

      <section className="flex min-h-[60vh] flex-col overflow-hidden rounded-xl border border-border bg-card" aria-label="Conversation">
        {selected && (
          <div className="flex items-center gap-2 border-b border-border px-5 py-3 text-xs text-muted-foreground">
            <ModeBadge mode={selected.mode} /> Context: <span className="truncate font-medium text-foreground">{selected.filename}</span>
          </div>
        )}
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5" aria-live="polite">
          {messages.length === 0 ? (
            <div className="m-auto flex max-w-lg flex-col items-center gap-4 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-lavender-soft">
                <Sparkles className="size-5 text-primary" aria-hidden="true" />
              </span>
              <p className="text-sm text-muted-foreground">
                {selected ? 'Ask anything about this investigation.' : 'Select an investigation for grounded answers, or ask a general verification question.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-secondary">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'max-w-[85%] self-end rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground' : 'max-w-[85%] self-start text-sm leading-relaxed whitespace-pre-wrap'}>
                {m.parts.map((p, i) => (p.type === 'text' ? <span key={i}>{p.text}</span> : null))}
              </div>
            ))
          )}
          {status === 'submitted' && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Thinking" />}
          {error && <p role="alert" className="text-sm text-destructive">The assistant could not respond. Please try again.</p>}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
          className="flex items-end gap-2 border-t border-border p-3"
        >
          <label htmlFor="assistant-input" className="sr-only">Message</label>
          <textarea
            id="assistant-input"
            rows={1}
            value={input}
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault()
                send(input)
              }
            }}
            placeholder="Ask about evidence, sources or next steps…"
            className="max-h-40 min-h-10 flex-1 resize-none rounded-lg bg-secondary px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send message">
            <ArrowUp className="size-4" aria-hidden="true" />
          </Button>
        </form>
      </section>
    </>
  )
}
