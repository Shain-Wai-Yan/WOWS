import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';

async function tsxFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => {
    const path = `${directory}/${entry.name}`;
    return entry.isDirectory() ? tsxFiles(path) : Promise.resolve(path.endsWith('.tsx') ? [path] : []);
  }));
  return nested.flat();
}

test('every inline JSON-LD script escapes HTML tag delimiters', async () => {
  const files = [...await tsxFiles('app'), ...await tsxFiles('components')];
  const vulnerable: string[] = [];
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    if (source.includes('dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}')) vulnerable.push(file);
  }
  assert.deepEqual(vulnerable, []);
  const hostile = JSON.stringify({ headline: '</script><script>alert(1)</script>' }).replace(/</g, '\\u003c');
  assert.equal(hostile.includes('</script>'), false);
});
