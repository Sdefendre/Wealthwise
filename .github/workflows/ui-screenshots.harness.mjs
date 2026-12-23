#!/usr/bin/env node
// Runs the github-script body from ui-screenshots.yml against stubbed core/github/context.
// No dependencies: `node .github/workflows/ui-screenshots.harness.mjs`.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
// Keys are the exact Markdown inputs. Values come from GitHub's /markdown
// endpoint in gfm mode with Sdefendre/Wealthwise as the repository context.
const rendered = JSON.parse(readFileSync(path.join(here, 'ui-screenshots.rendered.json'), 'utf8'));
const OWNER = 'Sdefendre';
const REPO = 'Wealthwise';
const UI_FILE = 'app/page.tsx';
const RENAMED_TO = 'notes.md'; // a path outside the UI globs
const OTHER_FILE = 'lib/util.ts'; // a path outside the UI globs
const OTHER_RENAMED_TO = 'lib/util.js';

const U = (id) => `https://github.com/user-attachments/assets/${id}`;
const BEFORE = U('aaaa1111');
const AFTER = U('bbbb2222');
const BEFORE2 = U('cccc3333');
const AFTER2 = U('dddd4444');

// --- extract the github-script body -------------------------------------------------

const workflow = readFileSync(path.join(here, 'ui-screenshots.yml'), 'utf8').split(/\r?\n/);
const start = workflow.findIndex((line) => /^\s*script: \|\s*$/.test(line));
if (start < 0) throw new Error('ui-screenshots.yml: github-script `script: |` block not found');
const firstBody = workflow.slice(start + 1).find((line) => line.trim());
const indent = firstBody.match(/^[ \t]*/)[0].length;
const body = [];
for (let i = start + 1; i < workflow.length; i++) {
  const line = workflow[i];
  if (line.trim() && line.match(/^[ \t]*/)[0].length < indent) break;
  body.push(line.slice(indent));
}
const script = body.join('\n');
if (!/core\.setFailed/.test(script)) throw new Error('ui-screenshots.yml: script body looks truncated');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const gate = new AsyncFunction('core', 'github', 'context', script);

// --- stubs --------------------------------------------------------------------------

const run = async (prBody, files, labels = []) => {
  const failed = [];
  const infos = [];
  const notices = [];
  const core = {
    info: (m) => infos.push(String(m)),
    notice: (m) => notices.push(String(m)),
    setFailed: (m) => failed.push(String(m)),
  };
  const github = { paginate: async () => files, rest: { pulls: {
    listFiles: {},
    get: async ({ owner, repo, pull_number, headers }) => {
      if (owner !== OWNER || repo !== REPO || pull_number !== 1 ||
          headers.accept !== 'application/vnd.github.full+json') throw new Error('Unexpected PR request');
      if (!Object.hasOwn(rendered, prBody)) throw new Error('Missing rendered fixture');
      return { data: { body_html: rendered[prBody] } };
    },
  } } };
  const context = {
    payload: { pull_request: { number: 1, body: prBody, labels: labels.map((name) => ({ name })) } },
    repo: { owner: OWNER, repo: REPO },
  };
  await gate(core, github, context);
  return { failed, infos: infos.join('\n'), notices: notices.join('\n') };
};

const B = (...lines) => lines.join('\n');
const uiFiles = (name = UI_FILE) => [{ filename: name }];
const rename = (from, to) => [{ filename: to, previous_filename: from, status: 'renamed' }];

// --- tiny assertion harness ----------------------------------------------------------

let passed = 0;
const failures = [];
const check = (name, ok, detail) => {
  if (ok) {
    passed += 1;
    console.log(`ok - ${name}`);
    return;
  }
  failures.push(`${name}${detail ? ` (${detail})` : ''}`);
  console.log(`not ok - ${name}${detail ? ` -> ${detail}` : ''}`);
};

const expectPass = async (name, prBody, options = {}) => {
  const r = await run(prBody, options.files || uiFiles(), options.labels);
  check(name, !r.failed.length && /Before and After images found/.test(r.infos), JSON.stringify(r));
};

const expectFail = async (name, prBody, options = {}) => {
  const r = await run(prBody, options.files || uiFiles(), options.labels);
  const missing = options.missing || ['Before', 'After'];
  const wanted = `missing: ${missing.join(', ')}`;
  check(name, r.failed.length === 1 && r.failed[0].includes(wanted), JSON.stringify(r));
};

const expectNoUi = async (name, options = {}) => {
  const r = await run(options.body || '', options.files, options.labels);
  check(name, !r.failed.length && /No UI files changed|screenshot check skipped/.test(`${r.infos}\n${r.notices}`), JSON.stringify(r));
};

// --- escaped markers cannot satisfy the gate ---------------------------------------

await expectFail(
  'escaped inline image markers do not count',
  B('Before', '', `\\![Before](${BEFORE})`, '', 'After', '', `\\![After](${AFTER})`),
);

await expectFail(
  'escaped reference-style images do not count',
  B('Before', '', '\\![Before][b]', '', 'After', '', '\\![After][a]', '', `[b]: ${BEFORE}`, `[a]: ${AFTER}`),
);

await expectPass(
  'an even backslash run leaves a real image',
  B(`\\\\![Before](${BEFORE})`, '', `\\\\![After](${AFTER})`),
);

// --- unquoted HTML attribute values -------------------------------------------------

await expectPass(
  'unquoted src before alt ends at whitespace',
  B('Before', '', `<img src=${BEFORE} width="400" alt="Before">`, '', 'After', '', `<img src=${AFTER} width="400" alt="After">`),
);

await expectPass(
  'unquoted alt before src ends at whitespace',
  B(`<img alt="Before" src=${BEFORE} width="400">`, '', `<img alt="After" src=${AFTER} width="400">`),
);

await expectFail(
  'attribute-like text inside a quoted value is not an attribute',
  B(`<img title=" src=${BEFORE} alt=Before">`, '', `<img title=" src=${AFTER} alt=After">`),
);

await expectFail(
  'unquoted src still has to be a hosted image',
  B(`<img src=https://example.com/shot.png alt="Before">`, '', `<img src=${AFTER} width="400" alt="After">`),
  { missing: ['Before'] },
);

// --- renames ------------------------------------------------------------------------

await expectFail(
  'moving a UI file outside the UI globs still requires screenshots',
  '',
  { files: rename(UI_FILE, RENAMED_TO) },
);

await expectFail(
  'moving a non-UI file into the UI globs still requires screenshots',
  '',
  { files: rename(OTHER_FILE, UI_FILE) },
);

await expectNoUi('renaming only non-UI files needs no screenshots', { files: rename(OTHER_FILE, OTHER_RENAMED_TO) });

await expectFail('a UI change with an empty body fails', '');

// --- list items keep their rendered images ------------------------------------------

await expectPass(
  'images indented under list items are content, not code',
  B('- Before', '', `    ![Before](${BEFORE})`, '- After', '', `    ![After](${AFTER})`),
);

await expectFail(
  'four spaces past the list content column is still a code block',
  B('- Before', '', `      ![Before](${BEFORE})`, `      ![After](${AFTER})`),
);

// --- indented code blocks stay dropped ----------------------------------------------

await expectFail(
  'top-level four-space code block images are not screenshots',
  B('Examples:', '', `    ![Before](${BEFORE})`, `    ![After](${AFTER})`),
);

await expectFail(
  'top-level tab-indented code block images are not screenshots',
  B('Examples:', '', `\t![Before](${BEFORE})`, `\t![After](${AFTER})`),
);

await expectPass(
  'a paragraph in the parent item restores the parent content column',
  B('- Before', '  - Details', '  Parent paragraph', '', `    ![Before](${BEFORE})`, '- After', '  - Details', '  Parent paragraph', '', `    ![After](${AFTER})`),
);

await expectFail(
  'a four-space-indented list line is still a code block',
  B(`    - ![Before](${BEFORE})`, `    - ![After](${AFTER})`),
);

// --- reference definitions ----------------------------------------------------------

await expectFail(
  'a definition that continues a paragraph is not a definition',
  B('![Before][b]', '', '![After][a]', '', 'Prose that keeps going', `[b]: ${BEFORE}`, `[a]: ${AFTER}`),
);

await expectFail(
  'a blank line ends an incomplete definition',
  B('[unused]:', '', `    ![Before](${BEFORE})`, `    ![After](${AFTER})`),
);

await expectPass(
  'a thematic break is a definition boundary',
  B('![Before][b]', '', '![After][a]', '', '---', `[b]: ${BEFORE}`, `[a]: ${AFTER}`),
);

await expectPass(
  'a setext underline is a definition boundary',
  B('Screenshots', '===', `[b]: ${BEFORE}`, `[a]: ${AFTER}`, '', '![Before][b]', '', '![After][a]'),
);

await expectPass(
  'a destination on the following indented line resolves',
  B('![Before][b]', '', '![After][a]', '', '[b]:', `    ${BEFORE}`, '', '[a]:', `    ${AFTER}`),
);

await expectPass(
  'parenthesized text after a full reference image still resolves the label',
  B(`![Before][b](original)`, '', `![After][a](original)`, '', `[b]: ${BEFORE}`, `[a]: ${AFTER}`),
);

await expectFail(
  'image markdown inside a definition title is not a screenshot',
  B(`[unused]: https://example.com "![Before](${BEFORE}) ![After](${AFTER})"`),
);

await expectPass(
  'the first definition of a label wins',
  B('![Before][b]', '', '![After][b]', '', `[b]: ${BEFORE}`, '[b]: https://example.com/bad.png'),
);

await expectFail(
  'a later duplicate definition cannot replace a hosted one',
  B('![Before][b]', '', '![After][b]', '', '[b]: https://example.com/bad.png', `[b]: ${BEFORE}`),
);

await expectPass(
  'reference labels collapse internal whitespace and ignore case',
  B('**Before:** ![shot][My   Shot]', '', '**After:** ![shot][MY SHEET]', '', `[my shot]: ${BEFORE}`, `[my  sheet]: ${AFTER}`),
);

// --- regressions --------------------------------------------------------------------

await expectPass(
  'tables with outer pipes match their column headers',
  B('| Before | After |', '| --- | --- |', `| ![x](${BEFORE}) | ![y](${AFTER}) |`),
);

await expectPass(
  'a delimiter-like body row does not replace table headers',
  B('| Before | After |', '| --- | --- |', '| --- | --- |', `| ![x](${BEFORE}) | ![y](${AFTER}) |`),
);

await expectPass(
  'tables without outer pipes match their column headers',
  B('Before | After', '--- | ---', `![x](${BEFORE}) | ![y](${AFTER})`),
);

await expectPass(
  'a four-space indented fence is a code block, not a fence',
  B('Examples:', '', '    ```', '', `![Before](${BEFORE})`, '', `![After](${AFTER})`),
);

await expectPass(
  'a fence whose info string contains a backtick does not open',
  B('```example`', '', `![Before](${BEFORE})`, '', `![After](${AFTER})`),
);

await expectFail(
  'a double-backtick code span keeps image markdown hidden',
  B('``![Before](' + BEFORE + ') ` tick``', '', '``![After](' + AFTER + ') ` tick``'),
);

await expectFail(
  'removing an inline code span cannot fuse text into an image',
  B('!`code`[Before](' + BEFORE + ')', '', '!`code`[After](' + AFTER + ')'),
);

await expectFail(
  'fenced examples do not count',
  B('Before', '', '```md', `![Before](${BEFORE})`, `![After](${AFTER})`, '```'),
);

await expectPass(
  'an <img> tag wrapped over several lines is one element',
  B('<img', '  alt="Before"', `  src="${BEFORE}">`, '', '<img', '  alt="After"', `  src="${AFTER}">`),
);

await expectPass(
  'a label on the same line as its image counts',
  B(`**Before:** ![shot](${BEFORE})`, '', `**After:** ![shot](${AFTER})`),
);

await expectPass(
  'user-images.githubusercontent.com counts as hosted',
  B(`![Before](https://user-images.githubusercontent.com/1/aaa.png)`, '', `![After](${AFTER})`),
);

await expectFail(
  'plain external image URLs are not hosted screenshots',
  B(`![Before](https://example.com/shot.png)`, '', `![After](${AFTER})`),
  { missing: ['Before'] },
);

await expectFail(
  'http attachment URLs are not hosted screenshots',
  B(`![Before](${BEFORE.replace('https:', 'http:')})`, '', `![After](${AFTER})`),
  { missing: ['Before'] },
);

await expectNoUi('the no-screenshots label still skips the check', {
  files: uiFiles(),
  labels: ['no-screenshots'],
});

await expectFail(
  'a dedented fence after an indented example hides image examples',
  B('    example', '', '~~~md', `![Before](${BEFORE})`, `![After](${AFTER})`, '~~~'),
);
await expectPass(
  'a heading separates tables even when it contains a pipe',
  B('Name | Value', '--- | ---', 'a | b', '# Screenshots | comparison',
    'Before | After', '--- | ---', `![x](${BEFORE}) | ![y](${AFTER})`),
);
await expectPass(
  'a malformed definition title leaves its images visible',
  B(`[unused]: https://example.com "![Before](${BEFORE}) ![After](${AFTER})`),
);

await expectPass(
  'trailing inline code keeps an apparent definition in paragraph text',
  B(`[unused]: https://example.com "![Before](${BEFORE}) ![After](${AFTER})"\`extra\``),
);

await expectPass(
  'reference titles may span lines, including after a separate destination',
  B('![Before][b]', '![After][a]', '', `[b]: ${BEFORE} "Before`, 'screenshot"',
    '[a]:', AFTER, '(After', 'screenshot)'),
);
await expectPass(
  'literal backticks in reference labels survive inline processing',
  B('![Before][b`x`]', '![After][a`x`]', '', '[b`x`]: ' + BEFORE, '[a`x`]: ' + AFTER),
);
await expectFail(
  'multiline definition titles do not contribute images',
  B('[unused]: https://example.com', '"caption', `![Before](${BEFORE}) ![After](${AFTER})"`),
);

await expectPass(
  'a heading interrupts an apparent multiline title',
  B('[unused]: https://example.com "caption', '# Screenshots', `![Before](${BEFORE}) ![After](${AFTER})"`),
);
await expectFail(
  'an escaped backtick is separate from the opening delimiter',
  B('\\``![Before](' + BEFORE + ') ![After](' + AFTER + ')`'),
);
// GitHub closes the table and renders this four-space line as <pre><code>.
await expectFail(
  'a code block below a table cannot provide screenshots',
  B('Before | After', '--- | ---', `    # ![x](${BEFORE}) | ![y](${AFTER})`),
);

await expectPass(
  'quoted definitions keep multiline titles in their container',
  B('![Before][b]', '![After][a]', '', '> [b]: ' + BEFORE + ' "caption',
    '> continued"', '> [a]:', '> ' + AFTER + ' "caption', '> continued"'),
);
await expectFail(
  'an image label cannot consume the closing delimiter of inline code',
  B('`![Before][b`]', '`![After][a`]', '', '[b`]: ' + BEFORE, '[a`]: ' + AFTER),
);

await expectPass(
  'inline code before a dash does not interrupt a table',
  B('Before | After', '--- | ---', '`old` - ![x](' + BEFORE + ') | ![y](' + AFTER + ')'),
);
await expectFail(
  'indented examples after a closing fence remain code',
  B('~~~', 'example', '~~~', '    ~~~', `    ![Before](${BEFORE})`, `    ![After](${AFTER})`),
);
await expectFail(
  'attribute text cannot supply reference definitions',
  B('![Before][b]', '![After][a]', '', '<img title="', '[b]: ' + BEFORE, '[a]: ' + AFTER, '">'),
);

await expectPass(
  'an incomplete image example cannot absorb later references',
  B('Example: `<img`', '', '![Before][b]', '![After][a]', '', '[b]: <' + BEFORE + '>', '[a]: <' + AFTER + '>'),
);
await expectPass(
  'quoted destinations under wide list markers keep their indentation',
  B('![Before][b]', '![After][a]', '', '100. Item', '', '     > [b]:', '     > ' + BEFORE, '     > [a]:', '     > ' + AFTER),
);
await expectFail(
  'closing brackets inside code do not make reference images',
  B('![Before`][b]`', '![After`][a]`', '', '[b]: ' + BEFORE, '[a]: ' + AFTER),
);
await expectPass(
  'backticks in wrapped HTML alt attributes are literal',
  B('<img alt="`Before', 'screenshot`" src="' + BEFORE + '">', '', '<img alt="`After', 'screenshot`" src="' + AFTER + '">'),
);
await expectFail(
  'invalid fence can start a multiline code span',
  B('```example`', '![Before](' + BEFORE + ')', '![After](' + AFTER + ')', 'end ```'),
);
await expectFail(
  'lazy paragraph continuation retains its list fence',
  B('- Example', 'continuation', '    ~~~md', '    ![Before](' + BEFORE + ')', '    ![After](' + AFTER + ')', '    ~~~'),
);

await expectPass(
  'a hash inside a real table cell retains column labels',
  "Before | After\n--- | ---\n| # ![x](https://github.com/user-attachments/assets/aaaa1111) | ![y](https://github.com/user-attachments/assets/bbbb2222) |",
);

await expectPass(
  'repo blob and raw URLs remain valid',
  "![Before](https://github.com/Sdefendre/Wealthwise/blob/main/docs/image.png?raw=true) ![After](https://raw.githubusercontent.com/Sdefendre/Wealthwise/main/docs/other.png)",
);

await expectPass(
  'table headers retain labels across line breaks',
  "Before<br>Desktop | After<br>Desktop\n--- | ---\n![x](https://github.com/user-attachments/assets/aaaa1111) | ![y](https://github.com/user-attachments/assets/bbbb2222)",
);

await expectFail(
  'a trailing caption cannot label a later image',
  "![Before](https://github.com/user-attachments/assets/aaaa1111) After\n\n![shot](https://github.com/user-attachments/assets/bbbb2222)",
  { missing: ['After'] },
);

await expectPass(
  'table body labels survive a line break',
  "One | Two\n--- | ---\nBefore<br>![x](https://github.com/user-attachments/assets/aaaa1111) | After<br>![y](https://github.com/user-attachments/assets/bbbb2222)",
);

await expectFail(
  'a label in an adjacent table cell cannot leak',
  "One | Two\n--- | ---\nBefore<br> | ![x](https://github.com/user-attachments/assets/aaaa1111)\nAfter | ![y](https://github.com/user-attachments/assets/bbbb2222)",
);

await expectPass(
  'a fresh label line after an image still applies',
  "![Before](https://github.com/user-attachments/assets/aaaa1111)\nAfter\n![shot](https://github.com/user-attachments/assets/bbbb2222)",
);

await expectPass(
  'decorative badges preserve captions on label lines',
  "Before ![badge](https://example.org/badge.png)\n\n![x](https://github.com/user-attachments/assets/aaaa1111)\n\n![badge](https://example.org/badge.png) After\n\n![y](https://github.com/user-attachments/assets/bbbb2222)",
);

await expectPass(
  'a decorative image between a label and a screenshot is ignored',
  "Before ![badge](https://example.org/badge.png) ![x](https://github.com/user-attachments/assets/aaaa1111)\n\nAfter ![badge](https://example.org/badge.png) ![y](https://github.com/user-attachments/assets/bbbb2222)",
);

// --- summary ------------------------------------------------------------------------

if (failures.length) {
  console.error(`\n${failures.length} failed, ${passed} passed`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`\n${passed} passed`);
}
