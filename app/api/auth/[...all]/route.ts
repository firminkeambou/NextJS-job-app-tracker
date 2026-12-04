// this is for better-auth
import { auth } from '@/lib/auth/auth';
import { toNextJsHandler } from 'better-auth/next-js';

export const { GET, POST } = toNextJsHandler(auth); // toNextJsHandler is a function that converts the better-auth handler to a Next.js handler, so that it can be used in the Next.js API route. It takes the better-auth handler as an argument and returns an object with GET and POST methods that can be used in the Next.js API route.
