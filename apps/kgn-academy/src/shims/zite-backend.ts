import type { z } from 'zod';

export interface ZiteErrorOptions {
  code: string;
  message: string;
  userFacingMessage?: string;
}

export class ZiteError extends Error {
  code: string;
  userFacingMessage: string;

  constructor(opts: ZiteErrorOptions) {
    super(opts.message);
    this.name = 'ZiteError';
    this.code = opts.code;
    this.userFacingMessage = opts.userFacingMessage ?? opts.message;
  }
}

export interface EndpointContext {
  user?: { id: string; email: string };
}

export interface EndpointDefinition<TInput extends z.ZodTypeAny, TOutput extends z.ZodTypeAny> {
  description?: string;
  authenticated?: boolean;
  inputSchema: TInput;
  outputSchema: TOutput;
  execute: (args: {
    input: z.infer<TInput>;
    context: { user: { id: string; email: string } };
  }) => Promise<z.infer<TOutput>> | z.infer<TOutput>;
}

export function createEndpoint<TInput extends z.ZodTypeAny, TOutput extends z.ZodTypeAny>(
  def: EndpointDefinition<TInput, TOutput>
): EndpointDefinition<TInput, TOutput> {
  return def;
}
