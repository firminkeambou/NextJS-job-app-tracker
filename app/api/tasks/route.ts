import { NextResponse } from 'next/server';

// Mock in-memory database
let tasks = [
  { id: 1, title: 'Learn Next.js 16', completed: false },
  { id: 2, title: 'Build an API route', completed: true },
];

// Handle GET requests: /api/tasks
export async function GET() {
  return NextResponse.json({ tasks }, { status: 200 });
}

// test GET
//curl http://localhost:3000/api/tasks

// Handle POST requests: /api/tasks
export async function POST(request: Request) {
  const body = await request.json();

  if (!body.title) {
    return NextResponse.json({ error: 'Title is required' }, { status: 400 });
  }

  const newTask = {
    id: Date.now(),
    title: body.title,
    completed: false,
  };

  tasks.push(newTask);
  return NextResponse.json({ task: newTask }, { status: 201 });
}

/*  TEST POST*/

/* curl -X POST http://localhost:3000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title": "Test my new endpoint"}' */
