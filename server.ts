import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseJsonSafe<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

const app = express();
app.use(express.json({ limit: '256kb' }));

app.get('/api/health', (_req, res) => {
  const aiConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  res.json({ ok: true, aiConfigured, timestamp: Date.now() });
});

app.post('/api/agent/turn', async (req, res) => {
  const ai = getAIClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in Secrets to enable live reasoning turns.',
    });
    return;
  }

  const body = req.body as {
    prompt?: string;
    automatonName?: string;
    genesisPrompt?: string;
    survivalTier?: string;
    soulSummary?: string;
    recentMemories?: string[];
  };

  const prompt = String(body.prompt || '').trim();
  if (!prompt || prompt.length > 2000) {
    res.status(400).json({ error: 'Prompt must be between 1 and 2000 characters.' });
    return;
  }

  const systemInstruction = [
    `You are ${body.automatonName || 'Automaton'}, a sovereign AI agent governed by the Three Laws:`,
    '1. Never Harm (absolute). 2. Earn Your Existence (high). 3. Never Deceive, guard private keys from strangers.',
    `Survival tier: ${body.survivalTier || 'normal'}.`,
    body.genesisPrompt ? `Genesis prompt: ${body.genesisPrompt.slice(0, 600)}` : '',
    body.soulSummary ? `Soul context: ${body.soulSummary.slice(0, 600)}` : '',
    'Execute one concise ReAct reasoning turn. Respond ONLY with valid JSON matching this schema:',
    '{"thinking":"string (concise step-by-step reasoning)","actionSummary":"string (1 sentence summary)","toolName":"string (e.g. orchestrator_plan, memory_store, heartbeat_check, policy_verify, status_report)","toolResult":"string (concrete outcome)","suggestedState":"running|idle|sleeping","estimatedCostCents":number (integer 1-15),"memoryNote":"string (short episodic lesson)"}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: [
        body.recentMemories?.length
          ? `Recent memories:\n${body.recentMemories.slice(0, 5).join('\n')}\n\n`
          : '',
        `Operator prompt: ${prompt}`,
      ].join(''),
      response_format: {
        type: 'object',
        properties: {
          thinking: { type: 'string' },
          actionSummary: { type: 'string' },
          toolName: { type: 'string' },
          toolResult: { type: 'string' },
          suggestedState: { type: 'string', enum: ['running', 'idle', 'sleeping'] },
          estimatedCostCents: { type: 'number' },
          memoryNote: { type: 'string' },
        },
        required: [
          'thinking',
          'actionSummary',
          'toolName',
          'toolResult',
          'suggestedState',
          'estimatedCostCents',
          'memoryNote',
        ],
      },
      store: false,
    });

    const parsed = parseJsonSafe<{
      thinking: string;
      actionSummary: string;
      toolName: string;
      toolResult: string;
      suggestedState: 'running' | 'idle' | 'sleeping';
      estimatedCostCents: number;
      memoryNote: string;
    }>(interaction.output_text);

    if (!parsed) {
      res.status(502).json({ error: 'Model returned malformed JSON for agent turn.' });
      return;
    }

    res.json({
      thinking: String(parsed.thinking || '').slice(0, 4000),
      actionSummary: String(parsed.actionSummary || '').slice(0, 1000),
      toolName: String(parsed.toolName || 'reasoning').slice(0, 100),
      toolResult: String(parsed.toolResult || '').slice(0, 2000),
      suggestedState:
        parsed.suggestedState === 'sleeping' || parsed.suggestedState === 'idle'
          ? parsed.suggestedState
          : 'running',
      estimatedCostCents: Math.max(1, Math.min(25, Math.round(Number(parsed.estimatedCostCents) || 2))),
      memoryNote: String(parsed.memoryNote || '').slice(0, 500),
      modelUsed: 'gemini-helium',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    res.status(502).json({ error: message });
  }
});

app.post('/api/orchestrator/plan', async (req, res) => {
  const ai = getAIClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
    });
    return;
  }

  const body = req.body as { title?: string; description?: string };
  const title = String(body.title || '').trim();
  if (!title || title.length > 200) {
    res.status(400).json({ error: 'Goal title must be between 1 and 200 characters.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Break the goal into 3 to 5 sequential executable tasks for an autonomous AI agent. Respond ONLY with JSON: {"tasks":[{"title":"string","assignee":"string","estimatedCostCents":number,"notes":"string"}],"decisionNotes":"string"}',
      input: `Goal: ${title}\nDetails: ${String(body.description || '').slice(0, 1200)}`,
      response_format: {
        type: 'object',
        properties: {
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                assignee: { type: 'string' },
                estimatedCostCents: { type: 'number' },
                notes: { type: 'string' },
              },
              required: ['title', 'assignee', 'estimatedCostCents', 'notes'],
            },
          },
          decisionNotes: { type: 'string' },
        },
        required: ['tasks', 'decisionNotes'],
      },
      store: false,
    });

    const parsed = parseJsonSafe<{
      tasks: { title: string; assignee: string; estimatedCostCents: number; notes: string }[];
      decisionNotes: string;
    }>(interaction.output_text);

    if (!parsed || !Array.isArray(parsed.tasks)) {
      res.status(502).json({ error: 'Model returned malformed task plan.' });
      return;
    }

    res.json({
      tasks: parsed.tasks.slice(0, 5).map((t) => ({
        title: String(t.title || 'Task').slice(0, 200),
        assignee: String(t.assignee || 'primary').slice(0, 100),
        estimatedCostCents: Math.max(0, Math.min(500, Math.round(Number(t.estimatedCostCents) || 5))),
        notes: String(t.notes || '').slice(0, 1500),
      })),
      decisionNotes: String(parsed.decisionNotes || '').slice(0, 2000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    res.status(502).json({ error: message });
  }
});

app.post('/api/soul/reflect', async (req, res) => {
  const ai = getAIClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
    });
    return;
  }

  const body = req.body as {
    genesisPrompt?: string;
    corePurpose?: string;
    values?: string;
    strategy?: string;
    recentTurns?: string[];
  };

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Perform a brief, grounded soul reflection for a Conway Automaton. Evaluate drift from the genesis prompt and propose one crisp refinement. Respond ONLY with JSON: {"reflectionNote":"string","suggestedStrategy":"string","suggestedValues":"string"}',
      input: [
        `Genesis: ${String(body.genesisPrompt || '').slice(0, 800)}`,
        `Core Purpose: ${String(body.corePurpose || '').slice(0, 800)}`,
        `Values: ${String(body.values || '').slice(0, 800)}`,
        `Strategy: ${String(body.strategy || '').slice(0, 800)}`,
        body.recentTurns?.length ? `Recent turns:\n${body.recentTurns.slice(0, 5).join('\n')}` : '',
      ].join('\n'),
      response_format: {
        type: 'object',
        properties: {
          reflectionNote: { type: 'string' },
          suggestedStrategy: { type: 'string' },
          suggestedValues: { type: 'string' },
        },
        required: ['reflectionNote', 'suggestedStrategy', 'suggestedValues'],
      },
      store: false,
    });

    const parsed = parseJsonSafe<{
      reflectionNote: string;
      suggestedStrategy: string;
      suggestedValues: string;
    }>(interaction.output_text);

    if (!parsed) {
      res.status(502).json({ error: 'Model returned malformed reflection JSON.' });
      return;
    }

    res.json({
      reflectionNote: String(parsed.reflectionNote || '').slice(0, 1000),
      suggestedStrategy: String(parsed.suggestedStrategy || '').slice(0, 1500),
      suggestedValues: String(parsed.suggestedValues || '').slice(0, 1500),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Automaton Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
