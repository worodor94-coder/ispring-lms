#!/usr/bin/env node
import { writeFile } from 'node:fs/promises'
import { openClient } from './client.mts'
import { tools, validateInput } from './operations.mts'

function renderCsv(rows: Record<string, unknown>[]) {
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))]
  function cell(value: unknown) {
    let text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
    if (typeof value === 'string' && (/^[\t\r\n]/.test(text) || /^\s*[=+@-]/.test(text))) text = "'" + text
    return '"' + text.replaceAll('"', '""') + '"'
  }
  return '\uFEFF' + [columns.map(cell).join(','), ...rows.map(row => columns.map(key => cell(row[key])).join(','))].join('\r\n') + '\r\n'
}

const flagsFor = (name: string) => '--' + name.replace(/[A-Z]/g, char => '-' + char.toLowerCase())

async function main(args: string[]) {
  const [command, subcommand] = args
  const requested = command === 'doctor' ? command : [command, subcommand].filter(Boolean).join(' ')
  const tool = Object.values(tools).find(item => item.command === requested)
  if (!command || args.includes('--help') || args.includes('-h')) {
    if (tool) {
      console.log(`Usage: ispring ${tool.command} [--format table|json|csv] [--output FILE]`)
      for (const [name, field] of Object.entries(tool.fields)) {
        console.log(`  ${flagsFor(name)}${tool.required.includes(name) ? ' (required)' : ''}  ${field.description}`)
      }
    } else {
      console.log('Usage: ispring <command> [options]')
      for (const item of Object.values(tools)) console.log(`  ${item.command}`)
    }
    return
  }
  if (!tool) throw new Error('Unknown command. Run ispring --help.')
  const options = args.slice(tool.command.split(' ').length)
  const fields = new Map(Object.keys(tool.fields).map(name => [flagsFor(name), name]))
  const input: Record<string, unknown> = {}
  const seen = new Set<string>()
  let format = 'table'
  let output: string | undefined
  for (let index = 0; index < options.length; index++) {
    const option = options[index]
    if (seen.has(option)) throw new Error(`Repeated option ${option}.`)
    seen.add(option)
    const name = fields.get(option)
    if (!name && option !== '--format' && option !== '--output') throw new Error(`Unknown option ${option}.`)
    if (name && tool.fields[name].type === 'boolean') {
      input[name] = true
      continue
    }
    const value = options[++index]
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${option}.`)
    if (option === '--format') format = value
    else if (option === '--output') output = value
    else if (name) input[name] = tool.fields[name].type === 'integer' ? Number(value) : value
  }
  if (!['table', 'json', 'csv'].includes(format)) throw new Error('Invalid output format.')
  if (output && format === 'table') throw new Error('Specify --format csv or --format json when using --output.')
  const validated = validateInput(tool, input)
  const result = await tool.call(await openClient(), validated)
  const rows = Array.isArray(result.rows) ? result.rows : [result]
  const { rows: _rows, ...meta } = result
  if (format === 'table') {
    if (rows.length) console.table(rows)
    else console.log('No matching rows.')
    if (result.rows) console.log(JSON.stringify(meta))
  } else {
    const data = format === 'csv' ? renderCsv(rows) : JSON.stringify(result, null, 2) + '\n'
    if (output) await writeFile(output, data, { flag: 'wx' })
    else process.stdout.write(data)
    if (format === 'csv' && result.rows) process.stderr.write(JSON.stringify(meta) + '\n')
  }
}

try {
  await main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unexpected iSpring error.')
  process.exitCode = 1
}
