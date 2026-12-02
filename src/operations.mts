import type { ISpringClient } from './client.mts'

type Row = Record<string, unknown>
type Field = { type: 'string' | 'integer' | 'boolean', description: string, minimum?: number, maximum?: number }
type Fields = Record<string, Field>
type Input = Record<string, unknown>
type Tool = {
  command: string, description: string, fields: Fields, required: string[],
  call: (client: ISpringClient, input: Input) => Promise<Row>,
}

const id = { type: 'string', description: 'UUID of a record in iSpring' } as const
const pageSize = { type: 'integer', minimum: 1, maximum: 100, description: 'Maximum rows to return per API page' } as const
const cursor = { type: 'string', description: 'Continuation cursor from the previous response' } as const
const date = { type: 'string', description: 'ISO 8601 date and time with timezone offset' } as const
const courseId = { ...id, description: 'Course UUID from list_content' }
const userId = { ...id, description: 'Learner UUID' }
const pageFields = { limit: pageSize, cursor }

const selectedFields = {
  content: ['contentItemId', 'title', 'contentItemType', 'type', 'viewUrl'],
  modules: ['moduleId', 'contentItemId', 'courseId', 'title', 'viewUrl', 'moduleViewUrl'],
  enrollments: ['enrollmentId', 'courseId', 'learnerId', 'userId', 'accessDate', 'accessDateTime', 'dueDate', 'dueDateTime', 'expirationDate', 'enrollmentTypeGroup'],
  results: ['enrollmentId', 'courseId', 'userId', 'completionStatus', 'status', 'accessDate', 'dueDate', 'completionDate', 'awardedScore', 'passingScore', 'progress', 'timeSpent', 'isOverdue'],
  moduleResults: ['enrollmentId', 'courseId', 'moduleId', 'courseItemId', 'userId', 'completionStatus', 'status', 'awardedScore', 'passingScore', 'completionDate', 'timeSpent', 'progress', 'isOverdue'],
}

const project = (row: Row, keys: string[]) => Object.fromEntries(keys.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]]))

function page(body: Row, collection: string, columns: string[]) {
  const items = body[collection]
  if (!Array.isArray(items) || items.some(item => !item || typeof item !== 'object')) {
    throw new Error(`iSpring response is missing the ${collection} collection.`)
  }
  return {
    rows: items.map(row => project(row, columns)),
    nextCursor: typeof body.nextPageToken === 'string' && body.nextPageToken ? body.nextPageToken : null,
  }
}

function pageQuery(input: Input) {
  const params = new URLSearchParams({ pageSize: String(input.limit ?? 25) })
  if (input.cursor) params.set('pageToken', String(input.cursor))
  return params
}

async function listContent(client: ISpringClient, input: Input) {
  const params = pageQuery(input)
  if (input.courseId) params.append('contentItemIds[]', String(input.courseId))
  if (!input.query) return page(await client.read('content', params), 'contentItems', selectedFields.content)
  const needle = String(input.query).toLocaleLowerCase()
  const rows: Row[] = []
  const seen = new Set<string>()
  let nextCursor: string | null = null
  let pagesScanned = 0
  do {
    const batch = page(await client.read('content', params), 'contentItems', selectedFields.content)
    rows.push(...batch.rows.filter(row => String(row.title || '').toLocaleLowerCase().includes(needle)))
    nextCursor = batch.nextCursor
    pagesScanned++
    if (!nextCursor) break
    if (seen.has(nextCursor)) throw new Error('iSpring repeated a catalog cursor.')
    seen.add(nextCursor)
    params.set('pageToken', nextCursor)
  } while (pagesScanned < 10 && rows.length === 0)
  return { rows, nextCursor, pagesScanned }
}

function resultQuery(input: Input) {
  const params = pageQuery(input)
  params.set('courseIds', String(input.courseId))
  if (input.userId) params.set('userIds', String(input.userId))
  if (input.departmentId) params.set('departmentIds', String(input.departmentId))
  if (input.from) params.set('completionDate[startDate]', String(input.from))
  if (input.to) params.set('completionDate[endDate]', String(input.to))
  return params
}

async function progress(client: ISpringClient, input: Input) {
  const params = resultQuery(input)
  if (input.details) return page(await client.read('results', params), 'results', selectedFields.results)
  params.set('pageSize', '100')
  const counts: Record<string, number> = Object.create(null)
  const seen = new Set<string>()
  let total = 0
  let nextCursor: string | null = null
  let pagesScanned = 0
  do {
    const batch = page(await client.read('results', params), 'results', selectedFields.results)
    for (const row of batch.rows) {
      const status = String(row.completionStatus ?? row.status ?? 'unknown')
      counts[status] = (counts[status] ?? 0) + 1
    }
    total += batch.rows.length
    pagesScanned++
    nextCursor = batch.nextCursor
    if (!nextCursor) break
    if (seen.has(nextCursor)) throw new Error('iSpring repeated a report cursor.')
    seen.add(nextCursor)
    params.set('pageToken', nextCursor)
  } while (pagesScanned < 20)
  return { total, rows: Object.entries(counts).map(([status, count]) => ({ status, count })), nextCursor, complete: !nextCursor && !input.cursor, pagesScanned }
}

const resultFields = {
  courseId, userId,
  departmentId: { ...id, description: 'Department UUID' },
  from: date, to: date, ...pageFields,
}

export const tools: Record<string, Tool> = {
  check_connection: {
    command: 'doctor',
    description: 'Verify the local credentials and make a one-row read from the account catalog. No catalog content is returned.',
    fields: {}, required: [],
    async call(client) {
      page(await client.read('content', new URLSearchParams({ pageSize: '1' })), 'contentItems', selectedFields.content)
      return { ok: true, account: client.origin }
    },
  },
  list_content: {
    command: 'content list',
    description: 'List course and material metadata. Match a title substring or retrieve by ID. Continue with nextCursor when present.',
    fields: { query: { type: 'string', description: 'Title substring' }, courseId, ...pageFields }, required: [],
    call: listContent,
  },
  get_course_outline: {
    command: 'course outline',
    description: 'Read the modules of a course by its UUID. Continue with nextCursor when present.',
    fields: { courseId, ...pageFields }, required: ['courseId'],
    async call(client, input) {
      const params = pageQuery(input)
      params.set('courseIds', String(input.courseId))
      return page(await client.read('modules', params), 'modules', selectedFields.modules)
    },
  },
  list_enrollments: {
    command: 'enrollments list',
    description: 'Read a page of enrollments for one course, optionally filtered to one learner by UUID.',
    fields: { courseId, userId, ...pageFields }, required: ['courseId'],
    async call(client, input) {
      const params = pageQuery(input)
      params.append('courseIds[]', String(input.courseId))
      if (input.userId) params.append('learnerIds[]', String(input.userId))
      return page(await client.read('enrollments', params), 'enrollments', selectedFields.enrollments)
    },
  },
  get_progress_report: {
    command: 'report progress',
    description: 'Summarize course completion statuses or return pseudonymous detail for a requested course. Dates filter completion date. A partial summary has complete=false.',
    fields: { ...resultFields, details: { type: 'boolean', description: 'Return learner-level records instead of status counts' } },
    required: ['courseId'],
    call: progress,
  },
  get_module_results: {
    command: 'report module-results',
    description: 'Read course module results for an explicitly identified learner, such as a test account used for release acceptance.',
    fields: { ...resultFields, moduleId: { ...id, description: 'Module UUID from get_course_outline' } },
    required: ['courseId', 'userId'],
    async call(client, input) {
      const params = resultQuery(input)
      if (input.moduleId) params.set('moduleIds', String(input.moduleId))
      return page(await client.read('moduleResults', params), 'results', selectedFields.moduleResults)
    },
  },
}

export function validateInput(tool: Tool, raw: unknown): Input {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Expected a JSON object.')
  const input = raw as Input
  for (const required of tool.required) {
    if (!Object.hasOwn(input, required)) throw new Error(`Missing ${required}.`)
  }
  for (const [name, value] of Object.entries(input)) {
    if (!Object.hasOwn(tool.fields, name)) throw new Error(`Unknown option ${name}.`)
    const field = tool.fields[name]
    if (field.type === 'integer') {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < (field.minimum ?? 0) || value > (field.maximum ?? Infinity)) {
        throw new Error(`Invalid ${name}.`)
      }
      continue
    }
    if (typeof value !== field.type) throw new Error(`Invalid ${name}.`)
    if (typeof value !== 'string') continue
    if (!value.trim() || value.length > 2048) throw new Error(`Invalid ${name}.`)
    if (name.endsWith('Id') && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)) {
      throw new Error(`Invalid UUID for ${name}.`)
    }
    if ((name === 'from' || name === 'to') && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value)))) {
      throw new Error(`Invalid ISO 8601 timestamp for ${name}.`)
    }
  }
  if (typeof input.from === 'string' && typeof input.to === 'string' && Date.parse(input.from) > Date.parse(input.to)) {
    throw new Error('The start date must precede the end date.')
  }
  return input
}
