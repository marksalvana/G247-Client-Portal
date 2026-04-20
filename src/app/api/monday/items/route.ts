import { NextResponse } from 'next/server'

const READ_ONLY = NextResponse.json(
  { error: 'Monday.com write operations are disabled during development' },
  { status: 503 }
)

export async function POST() { return READ_ONLY }
export async function PATCH() { return READ_ONLY }
