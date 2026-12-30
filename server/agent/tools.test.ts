import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { runTool } from './tools'

let dir: string
beforeEach(() => void (dir = mkdtempSync(path.join(tmpdir(), 'tools-test-'))))
afterEach(() => rmSync(dir, { recursive: true, force: true }))
const write = (content: unknown) => runTool(dir, 'write_file', { path: 'a.ts', content }, new AbortController().signal)

it('refuses to write the history placeholder over a file', async () => {
  await write('const a = 1\n')
  await expect(write('[1256 chars omitted]')).rejects.toThrow(/placeholder/)
  await expect(write('\n[1256 chars omitted]\n')).rejects.toThrow(/placeholder/)
  expect(readFileSync(path.join(dir, 'a.ts'), 'utf8')).toBe('const a = 1\n')
})

it('still writes real code that mentions such text', async () => {
  await write("const s = '[12 chars omitted]'\n")
  expect(existsSync(path.join(dir, 'a.ts'))).toBe(true)
})
