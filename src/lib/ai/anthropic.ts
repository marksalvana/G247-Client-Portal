// Server-only Anthropic SDK singleton. Importing this file from a 'use
// client' component will fail at build time thanks to `server-only`.
//
// Both AI brief routes (/api/ai/check-brief, /api/ai/improve-brief) share
// the same client + model env, so a one-line change in `.env.local` swaps
// the model app-wide.

import 'server-only'
import Anthropic from '@anthropic-ai/sdk'

let _client: Anthropic | null = null

export function getAnthropic() {
  if (!_client) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY missing — add it to .env.local and Vercel project env.')
    }
    _client = new Anthropic() // reads ANTHROPIC_API_KEY from env automatically
  }
  return _client
}

export const MODEL_FAST = process.env.ANTHROPIC_MODEL_FAST ?? 'claude-haiku-4-5'
