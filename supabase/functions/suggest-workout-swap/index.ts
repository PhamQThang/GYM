import { createSwapHandler, loadSwapConfig } from './handler.ts';

// Minimal runtime surface for the repository's browser/Node type check.
declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): unknown;
};
Deno.serve(createSwapHandler(loadSwapConfig((key) => Deno.env.get(key))));
