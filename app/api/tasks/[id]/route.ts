import { NextResponse } from 'next/server';

// Next.js 16 requires awaiting the params Promise
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  return NextResponse.json({
    message: `Fetched details for task ID: ${id}`,
  });
}
