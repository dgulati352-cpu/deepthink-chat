const CEREBRAS_API_KEY = import.meta.env.VITE_CEREBRAS_API_KEY || '';
const CEREBRAS_BASE_URL = import.meta.env.VITE_CEREBRAS_BASE_URL || 'https://api.cerebras.ai/v1';

type ChatHistoryItem = { role: 'user' | 'assistant'; content: string };

function fallbackTitle(text: string): string {
  const cleaned = text.replace(/[`"'.,!?()[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Session';
  return cleaned.split(' ').slice(0, 5).join(' ');
}

export async function* sendMessageStream(
  prompt: string,
  history: ChatHistoryItem[] = [],
  _attachments: { mimeType: string; data: string }[] = [],
  _engine: string = 'Cerebras',
  _installedExtensions: string[] = [],
  model: string = 'llama3.1-8b'
) {
  if (!CEREBRAS_API_KEY) {
    yield 'Error: Missing VITE_CEREBRAS_API_KEY. Set it in your environment to use online mode.';
    return;
  }

  try {
    const response = await fetch(`${CEREBRAS_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${CEREBRAS_API_KEY}`
      },
      body: JSON.stringify({
        model,
        stream: true,
        messages: [...history, { role: 'user', content: prompt }]
      })
    });

    if (!response.ok) {
      yield `Error: Online request failed (${response.status}).`;
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      yield 'Error: Unable to read online response stream.';
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const payload = trimmed.replace(/^data:\s*/, '');
        if (payload === '[DONE]') continue;

        try {
          const parsed = JSON.parse(payload);
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (delta) yield delta;
        } catch {
          // Ignore malformed SSE chunks.
        }
      }
    }
  } catch (error) {
    console.error('Cerebras streaming error:', error);
    yield 'Error: Could not reach online model endpoint.';
  }
}

export async function generateTitle(firstMessage: string, model: string = 'llama3.1-8b') {
  const fallback = fallbackTitle(firstMessage);
  if (!CEREBRAS_API_KEY) return fallback;

  try {
    const response = await fetch(`${CEREBRAS_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${CEREBRAS_API_KEY}`
      },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: 'Create a concise 3-5 word chat title. Return title only.' },
          { role: 'user', content: firstMessage }
        ]
      })
    });

    if (!response.ok) return fallback;
    const data = await response.json();
    const title = (data?.choices?.[0]?.message?.content || '').trim().replace(/^['"]|['"]$/g, '');
    return title || fallback;
  } catch {
    return fallback;
  }
}

export async function getSmartSuggestions(history: any[], _model: string = 'llama3.1-8b') {
  const last = history?.[history.length - 1]?.text || '';
  const normalized = String(last).toLowerCase();

  if (!normalized) {
    return ['Summarize this', 'Give me next steps', 'Show a concrete example'];
  }

  if (normalized.includes('error') || normalized.includes('bug')) {
    return ['Find root cause', 'Suggest fix steps', 'Add debugging checklist'];
  }

  return ['Improve this response', 'Make it concise', 'Turn it into bullet points'];
}
