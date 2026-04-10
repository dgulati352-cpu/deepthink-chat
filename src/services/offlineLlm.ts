export const OFFLINE_LLM_BASE = (
  import.meta.env.VITE_OFFLINE_LLM_URL ||
  import.meta.env.OFFLINE_LLM_URL ||
  'http://localhost:11434'
).replace(/\/$/, '');

export const DEFAULT_OFFLINE_LLM_MODEL = (
  import.meta.env.VITE_OFFLINE_LLM_MODEL ||
  import.meta.env.OFFLINE_LLM_MODEL ||
  'llama3.2:3b'
).trim();

export const OFFLINE_CEREBRAS_MODEL = (
  import.meta.env.VITE_OFFLINE_CEREBRAS_MODEL ||
  import.meta.env.OFFLINE_CEREBRAS_MODEL ||
  DEFAULT_OFFLINE_LLM_MODEL
).trim();

export const OFFLINE_GPT_MODEL = (
  import.meta.env.VITE_OFFLINE_GPT_MODEL ||
  import.meta.env.OFFLINE_GPT_MODEL ||
  DEFAULT_OFFLINE_LLM_MODEL
).trim();

export function getOfflineModelForEngine(engine: string): string {
  if (engine === 'GPT-4') return OFFLINE_GPT_MODEL;
  if (engine === 'Cerebras') return OFFLINE_CEREBRAS_MODEL;
  return DEFAULT_OFFLINE_LLM_MODEL;
}

type ChatHistoryItem = { role: 'user' | 'assistant'; content: string };

function fallbackTitle(text: string): string {
  const cleaned = text
    .replace(/[`"'.,!?()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'New Offline Session';
  return cleaned.split(' ').slice(0, 5).join(' ');
}

function extractLatestUserText(history: any[]): string {
  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i];
    if (item?.role === 'user') {
      if (typeof item.text === 'string') return item.text;
      if (typeof item.content === 'string') return item.content;
      if (Array.isArray(item.parts)) {
        return item.parts.map((p: any) => p?.text || '').join(' ').trim();
      }
    }
  }
  return '';
}

export async function* sendMessageStream(
  prompt: string,
  history: ChatHistoryItem[] = [],
  attachments: { mimeType: string; data: string }[] = [],
  engine: string = 'Offline LLM',
  installedExtensions: string[] = [],
  model: string = DEFAULT_OFFLINE_LLM_MODEL
) {
  try {
    const messages = [
      ...history,
      { role: 'user' as const, content: prompt }
    ];

    if (attachments.length > 0) {
      yield 'Note: Offline LLM currently ignores file/image attachments.\n\n';
    }

    const response = await fetch(`${OFFLINE_LLM_BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        options: {
          temperature: 0.7
        }
      })
    });

    if (!response.ok) {
      yield `Error: Offline LLM request failed (${response.status}). Ensure Ollama is running at ${OFFLINE_LLM_BASE} and the model "${model}" is installed.`;
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      yield 'Error: Unable to read Offline LLM response stream.';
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
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line);
          const chunk = parsed?.message?.content;
          if (chunk) yield chunk;
        } catch {
          // Skip malformed chunks.
        }
      }
    }
  } catch (error) {
    console.error('Offline LLM Streaming Error:', error);
    yield `Error: Could not connect to Offline LLM at ${OFFLINE_LLM_BASE}. Start Ollama and make sure a local model is available.`;
  }
}

export async function generateTitle(firstMessage: string, model: string = DEFAULT_OFFLINE_LLM_MODEL) {
  const fallback = fallbackTitle(firstMessage);
  try {
    const response = await fetch(`${OFFLINE_LLM_BASE}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        prompt: `Create a concise 3-5 word title for this message. Return title only. Message: ${firstMessage}`
      })
    });

    if (!response.ok) return fallback;
    const data = await response.json();
    const title = (data?.response || '').trim().replace(/^['"]|['"]$/g, '');
    return title || fallback;
  } catch {
    return fallback;
  }
}

export async function getSmartSuggestions(history: any[], model: string = DEFAULT_OFFLINE_LLM_MODEL) {
  const latest = extractLatestUserText(history).toLowerCase();
  if (!latest) {
    return [
      'Explain this in simpler terms',
      'Give me a practical example',
      'Turn this into a checklist'
    ];
  }

  if (latest.includes('error') || latest.includes('bug')) {
    return [
      'Show me likely root causes',
      'Give me a step-by-step fix plan',
      'What logs should I check next?'
    ];
  }

  if (latest.includes('build') || latest.includes('app') || latest.includes('code')) {
    return [
      'Generate a minimal working version',
      'Refactor this for readability',
      'Add tests for this approach'
    ];
  }

  return [
    'Summarize this in bullet points',
    'What should I do next?',
    'Give me a faster alternative'
  ];
}
