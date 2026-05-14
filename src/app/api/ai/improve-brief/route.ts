import 'server-only'
import { handleBriefRequest } from '../_handler'

export const runtime = 'nodejs' // Anthropic SDK uses Node streams

export async function POST(req: Request) {
  return handleBriefRequest(req, 'improve')
}
