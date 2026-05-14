// Shared POST handler for /api/ai/check-brief + /api/ai/improve-brief.
// Both endpoints are otherwise identical — auth-gate, validate, call Claude,
// parse the JSON reply — so they share this implementation and only differ
// by the `mode` they pass in.
//
// Rate limiting TODO: wrap this with a per-user limiter (Map<userId, …> or
// Supabase counter) once usage volume justifies it. Today: nothing.

import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { getAnthropic, MODEL_FAST } from '@/lib/ai/anthropic'
import {
  buildSystemPrompt, buildUserMessage, parseJsonReply,
  type BriefAssistRequest,
} from '@/lib/ai/brief-assistant'

export async function handleBriefRequest(req: Request, mode: 'check' | 'improve') {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as Partial<BriefAssistRequest>
  if (!body?.draft || !body.draft.trim()) {
    return Response.json({ error: 'Please type a draft brief first.' }, { status: 400 })
  }
  if (body.draft.length > 8000) {
    return Response.json({ error: 'Draft is too long. Trim it to under 8,000 characters and try again.' }, { status: 413 })
  }
  if (!body.requestType || !body.requestTypeLabel) {
    return Response.json({ error: 'Missing request type context.' }, { status: 400 })
  }

  try {
    const client = getAnthropic()
    const res = await client.messages.create({
      model: MODEL_FAST,
      max_tokens: 1500,
      // Mark the system block ephemeral so subsequent calls within ~5 min
      // read it from cache (the preamble is large; the discount matters).
      system: [{
        type: 'text',
        text: buildSystemPrompt(mode),
        cache_control: { type: 'ephemeral' },
      }],
      messages: [{
        role: 'user',
        content: buildUserMessage({
          requestType:      body.requestType,
          requestTypeLabel: body.requestTypeLabel,
          fastTrack:        !!body.fastTrack,
          draft:            body.draft,
        }),
      }],
    })

    const text = res.content
      .map(b => (b.type === 'text' ? b.text : ''))
      .filter(Boolean)
      .join('\n')

    return Response.json(parseJsonReply(text))
  } catch (e: any) {
    const msg = e?.message ?? 'AI request failed'
    // Friendlier 500 when the key just isn't configured locally.
    if (/ANTHROPIC_API_KEY/.test(msg)) {
      return Response.json({ error: 'AI is not configured — ask the administrator.' }, { status: 500 })
    }
    console.error(`[ai/${mode}-brief] failed`, e)
    return Response.json({ error: msg }, { status: 500 })
  }
}
