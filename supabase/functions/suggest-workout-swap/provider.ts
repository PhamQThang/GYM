function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readChoice(response: unknown): string | undefined {
  if (
    !isObject(response) ||
    response.status !== 'completed' ||
    response.error != null ||
    response.incomplete_details != null ||
    !Array.isArray(response.output)
  )
    return;

  // Reasoning models may include reasoning items before the single answer.
  const message = response.output.at(-1);
  if (
    !response.output
      .slice(0, -1)
      .every((item: unknown) => isObject(item) && item.type === 'reasoning') ||
    !isObject(message) ||
    message.type !== 'message' ||
    message.role !== 'assistant' ||
    message.status !== 'completed' ||
    !Array.isArray(message.content) ||
    message.content.length !== 1
  )
    return;

  const [part] = message.content;
  if (
    !isObject(part) ||
    part.type !== 'output_text' ||
    typeof part.text !== 'string'
  )
    return;
  const patch: unknown = JSON.parse(part.text);
  if (
    isObject(patch) &&
    Object.keys(patch).length === 1 &&
    typeof patch.to === 'string'
  ) {
    return patch.to;
  }
}

export async function chooseExercise(
  {
    current,
    alternatives,
    preference
  }: {
    current: string;
    alternatives: string[];
    preference: string;
  },
  { key, model }: { key: string; model: string },
  signal: AbortSignal,
  request: typeof fetch
): Promise<string | null> {
  if (!alternatives.length) return null;
  if (!key.trim() || !model.trim() || signal.aborted)
    throw new Error('Swap provider failed');

  try {
    const response = await request('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json'
      },
      redirect: 'error',
      signal,
      body: JSON.stringify({
        model,
        store: false,
        max_output_tokens: 256,
        instructions:
          'Select one replacement exercise ID from alternatives that best matches the Vietnamese preference while preserving the movement of current. Choose "none" if no alternative fits or the IDs are unclear.',
        input: JSON.stringify({ current, alternatives, preference }),
        text: {
          format: {
            type: 'json_schema',
            name: 'exercise_swap',
            strict: true,
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['to'],
              properties: {
                to: { type: 'string', enum: [...alternatives, 'none'] }
              }
            }
          }
        }
      })
    });
    if (response.ok) {
      const choice = readChoice(await response.json());
      signal.throwIfAborted();
      if (choice === 'none') return null;
      if (choice && choice !== current && alternatives.includes(choice))
        return choice;
    }
  } catch {
    // Do not propagate request details, provider text, or JSON parser excerpts.
  }
  throw new Error('Swap provider failed');
}
