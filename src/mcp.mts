#!/usr/bin/env node
import { createInterface } from 'node:readline'
import { openClient } from './client.mts'
import { tools, validateInput } from './operations.mts'

type Message = { jsonrpc?: string, id?: string | number | null, method?: string, params?: Record<string, unknown> }
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const reader = createInterface({ input: process.stdin, crlfDelay: Infinity })
let client: ReturnType<typeof openClient> | undefined
let initialized = false

function send(payload: object) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...payload }) + '\n')
}

function failure(id: Message['id'], code: number, message: string) {
  send({ id: id ?? null, error: { code, message } })
}

async function handle(line: string) {
  let message: Message
  try { message = JSON.parse(line) } catch { return failure(null, -32700, 'Parse error') }
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return failure(message?.id, -32600, 'Invalid request')
  }
  const { id, method, params } = message
  if (id === undefined) {
    if (method === 'notifications/initialized') initialized = true
    return
  }
  if (method === 'initialize') {
    if (typeof params?.protocolVersion !== 'string') return failure(id, -32602, 'Missing protocol version')
    const protocolVersion = versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0]
    return send({ id, result: {
      protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'ispring-lms', version: '0.1.0' },
      instructions: 'Read-only iSpring LMS. Use a course UUID for reports. Follow nextCursor or disclose partial results. Prefer aggregate progress and return learner-level detail only when requested.',
    } })
  }
  if (method === 'ping') return send({ id, result: {} })
  if (!initialized) return failure(id, -32002, 'MCP session is not initialized')
  if (method === 'tools/list') {
    const entries = Object.entries(tools).map(([name, tool]) => ({
      name, description: tool.description,
      inputSchema: { type: 'object', properties: tool.fields, required: tool.required, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    }))
    return send({ id, result: { tools: entries } })
  }
  if (method !== 'tools/call') return failure(id, -32601, 'Method not found')
  const name = params?.name
  if (typeof name !== 'string' || !Object.hasOwn(tools, name)) return failure(id, -32602, 'Unknown tool')
  try {
    const tool = tools[name]
    const input = validateInput(tool, params?.arguments ?? {})
    client ??= openClient().catch(error => { client = undefined; throw error })
    const output = await tool.call(await client, input)
    send({ id, result: { content: [{ type: 'text', text: JSON.stringify(output) }] } })
  } catch (error) {
    const text = error instanceof Error ? error.message : 'Unexpected iSpring error.'
    send({ id, result: { isError: true, content: [{ type: 'text', text }] } })
  }
}

reader.on('line', line => { if (line.trim()) void handle(line) })
