'use strict';

// Claude API client wrapper.
// Ref: CLAUDE.md → Tech Stack → AI: claude-sonnet-4-6
// All calls use temperature=0 for deterministic, structured output.

const Anthropic = require('@anthropic-ai/sdk');

let _client;

function client() {
  if (!_client) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY environment variable is required.');
    }
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return _client;
}

/**
 * Send a text-only prompt. Returns the raw text response.
 * Callers are responsible for JSON.parse() when structured output is expected.
 */
async function callClaude(prompt, opts = {}) {
  const res = await client().messages.create({
    model:       opts.model       || process.env.CLAUDE_MODEL || 'claude-sonnet-4-6',
    max_tokens:  opts.max_tokens  || 2048,
    temperature: opts.temperature ?? 0,
    ...(opts.system ? { system: opts.system } : {}),
    messages: [{ role: 'user', content: prompt }],
  });
  return res.content[0].text;
}

/**
 * Send a prompt with an image URL (for form analysis).
 * Returns the raw text response.
 */
async function callClaudeWithImage(prompt, imageUrl, opts = {}) {
  const res = await client().messages.create({
    model:       opts.model      || process.env.CLAUDE_MODEL || 'claude-sonnet-4-6',
    max_tokens:  opts.max_tokens || 1024,
    temperature: opts.temperature ?? 0,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'url', url: imageUrl } },
        { type: 'text',  text: prompt },
      ],
    }],
  });
  return res.content[0].text;
}

/**
 * Send a multi-turn conversation (for coach AI).
 * messages: [{ role: 'user'|'assistant', content: string }]
 */
async function callClaudeMessages(messages, systemPrompt, opts = {}) {
  const res = await client().messages.create({
    model:       opts.model       || process.env.CLAUDE_MODEL || 'claude-sonnet-4-6',
    max_tokens:  opts.max_tokens  || 512,
    temperature: opts.temperature ?? 0,
    system:      systemPrompt,
    messages,
  });
  return res.content[0].text;
}

module.exports = { callClaude, callClaudeWithImage, callClaudeMessages };
