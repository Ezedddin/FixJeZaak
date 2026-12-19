/**
 * Vergelijkt AI-modellen op een paar voorbeeldzaken: elk model schrijft per
 * zaak een bezwaarbrief en een zaakbeoordeling via exact dezelfde code als
 * de app. Het resultaat komt naast elkaar in een Markdown-bestand.
 *
 * Kost echt geld (een paar cent per run) en heeft ANTHROPIC_API_KEY in
 * server/.env nodig.
 *
 *   npm run compare-models
 *   npm run compare-models -- --models claude-sonnet-5-5,claude-haiku-5-5,claude-opus-5-5
 *
 * Gebruikt een eigen database (prisma/compare.db), dus je echte zaken in
 * dev.db blijven onaangeroerd.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const serverRoot = path.resolve(import.meta.dirname, '..');
// Must be set before db.ts is imported; dotenv never overwrites it.
process.env.DATABASE_URL = 'file:./compare.db';

const { env } = await import('../src/env.js');
const { anthropic } = await import('../src/agent/claudeClient.js');
const { generateDocumentTool } = await import('../src/agent/tools/generateDocument.js');
const { assessCase } = await import('../src/agent/assessCase.js');
const { db } = await import('../src/db.js');

// Dollars per million tokens (input, output). Output includes thinking tokens.
const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-sonnet-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};

type Fact = { value: string | number; source: 'document'; needsConfirmation: false };
const fact = (value: string | number): Fact => ({ value, source: 'document', needsConfirmation: false });

const SAMPLE_CASES = [
  {
    name: 'Flitsboete CJIB',
    caseType: 'boete',
    description:
      'Ik ben geflitst op de A2 bij Utrecht. Volgens de beschikking reed ik 112 waar 100 mocht, maar op dat moment stonden er matrixborden met 120 omdat de spitsstrook open was.',
    hasEvidence: true,
    facts: {
      authority: fact('CJIB'),
      offence: fact('snelheidsovertreding'),
      fine_amount: fact(104),
      reference_number: fact('CJIB-2026-448812'),
      date: fact('2026-11-14'),
      measured_speed: fact(116),
      corrected_speed: fact(112),
      allowed_speed: fact(100),
      location: fact('A2 hectometerpaal 64.3, richting Amsterdam'),
    },
  },
  {
    name: 'Parkeerboete gemeente',
    caseType: 'boete',
    description:
      'Ik kreeg een naheffingsaanslag parkeerbelasting in Amsterdam, maar ik had via de app betaald. De parkeeractie stond alleen op een verkeerd kenteken door een typfout (één letter anders).',
    hasEvidence: true,
    facts: {
      authority: fact('Gemeente Amsterdam'),
      offence: fact('naheffingsaanslag parkeerbelasting'),
      fine_amount: fact(76.6),
      reference_number: fact('NH-2026-0931177'),
      date: fact('2026-12-02'),
      location: fact('Ferdinand Bolstraat, Amsterdam'),
    },
  },
  {
    name: 'Door rood gereden (geen bewijs)',
    caseType: 'boete',
    description:
      'Ik zou door rood gereden hebben op een kruispunt in Rotterdam, maar ik weet zeker dat het oranje was. Ik heb geen dashcambeelden.',
    hasEvidence: false,
    facts: {
      authority: fact('CJIB'),
      offence: fact('rijden door rood licht'),
      fine_amount: fact(290),
      reference_number: fact('CJIB-2026-551204'),
      date: fact('2026-11-28'),
      location: fact('Kruispunt Weena / Coolsingel, Rotterdam'),
    },
  },
  {
    name: 'WOZ-waarde te hoog',
    caseType: 'overheid',
    description:
      'De gemeente Utrecht heeft de WOZ-waarde van mijn appartement op € 465.000 gezet. Vergelijkbare appartementen in mijn portiek zijn dit jaar voor € 395.000 tot € 410.000 verkocht.',
    hasEvidence: true,
    facts: {
      authority: fact('Gemeente Utrecht'),
      offence: fact('WOZ-beschikking'),
      fine_amount: fact(465000),
      reference_number: fact('WOZ-2026-7781203'),
      date: fact('2026-02-27'),
    },
  },
];

type Usage = { calls: number; input: number; output: number; ms: number };
const emptyUsage = (): Usage => ({ calls: 0, input: 0, output: 0, ms: 0 });

function parseModels(): string[] {
  const index = process.argv.indexOf('--models');
  if (index !== -1 && process.argv[index + 1]) {
    return process.argv[index + 1].split(',').map((m) => m.trim()).filter(Boolean);
  }
  return [env.anthropicModel, env.anthropicModelFast];
}

function cost(model: string, usage: Usage): string {
  const price = PRICES[model];
  if (!price) return 'onbekend';
  const dollars = (usage.input * price[0] + usage.output * price[1]) / 1_000_000;
  return `$${dollars.toFixed(4)}`;
}

async function main() {
  if (!env.anthropicApiKey) {
    console.error('ANTHROPIC_API_KEY ontbreekt in server/.env.');
    process.exit(1);
  }
  const models = parseModels();
  console.log(`Modellen: ${models.join(', ')}`);
  console.log(`Zaken: ${SAMPLE_CASES.length}. Dit kost een paar cent.\n`);

  // A separate database, so dev.db stays untouched. Earlier runs' rows stay
  // in it; each run makes new cases, so they do not get in the way.
  execSync('npx prisma db push --skip-generate --schema=prisma/schema.prisma', {
    cwd: serverRoot,
    env: { ...process.env, DATABASE_URL: 'file:./compare.db' },
    stdio: 'ignore',
  });

  // Count tokens and time of every call, without changing what is sent.
  let current = emptyUsage();
  const messages = anthropic.messages as unknown as {
    create: (...args: unknown[]) => Promise<{ usage?: { input_tokens?: number; output_tokens?: number } }>;
  };
  const realCreate = messages.create.bind(messages);
  messages.create = async (...args: unknown[]) => {
    const started = Date.now();
    const response = await realCreate(...args);
    current.calls += 1;
    current.ms += Date.now() - started;
    current.input += response.usage?.input_tokens ?? 0;
    current.output += response.usage?.output_tokens ?? 0;
    return response;
  };

  const totals = new Map<string, Usage>(models.map((m) => [m, emptyUsage()]));
  const lines: string[] = [
    `# Modelvergelijking ${new Date().toLocaleString('nl-NL')}`,
    '',
    `Modellen: ${models.map((m) => `\`${m}\``).join(', ')}`,
    '',
  ];

  for (const sample of SAMPLE_CASES) {
    lines.push(`## ${sample.name}`, '', `> ${sample.description}`, '');
    for (const model of models) {
      // The letter and the assessment are the 'quality' tier: run it on this model.
      env.anthropicModel = model;
      current = emptyUsage();
      process.stdout.write(`${sample.name} — ${model} ... `);

      const kase = await db.case.create({
        data: {
          userId: 'compare-script',
          caseType: sample.caseType,
          facts: sample.facts,
          userStatement: sample.description,
          hasEvidence: sample.hasEvidence,
        },
      });

      let letter: string;
      try {
        const result = (await generateDocumentTool.handler(
          { caseId: kase.id, documentType: 'bezwaarschrift' },
          { caseId: kase.id },
        )) as { generated: boolean; paragraphs?: string[]; reason?: string; message?: string };
        letter = result.generated
          ? (result.paragraphs ?? []).join('\n\n')
          : `_Geen brief: ${result.reason}${result.message ? ` (${result.message})` : ''}_`;
      } catch (error) {
        letter = `_Fout: ${(error as Error).message}_`;
      }

      let assessment: string;
      try {
        const a = await assessCase(kase.id, { description: sample.description, hasEvidence: sample.hasEvidence });
        assessment = [
          `**Kans:** ${a.strength}`,
          '',
          a.summary,
          '',
          `**Voor:** ${a.inFavor.join(' · ') || '-'}`,
          '',
          `**Aandachtspunten:** ${a.potentialIssues.join(' · ') || '-'}`,
          '',
          `**Tegenargument:** ${a.counterArgument}`,
          '',
          `**Advies:** ${a.advice}`,
        ].join('\n');
      } catch (error) {
        assessment = `_Fout: ${(error as Error).message}_`;
      }

      const total = totals.get(model)!;
      for (const key of ['calls', 'input', 'output', 'ms'] as const) total[key] += current[key];
      const stats = `${(current.ms / 1000).toFixed(1)} s, ${current.input} in / ${current.output} uit tokens, ${cost(model, current)}`;
      console.log(stats);

      lines.push(
        `### ${model}`,
        '',
        `_${stats}_`,
        '',
        '#### Bezwaarbrief',
        '',
        letter,
        '',
        '#### Beoordeling',
        '',
        assessment,
        '',
      );
    }
  }

  lines.push(
    '## Totaal',
    '',
    '| Model | Aanroepen | Tijd | Tokens in | Tokens uit | Kosten |',
    '|---|---|---|---|---|---|',
  );
  for (const [model, total] of totals) {
    lines.push(
      `| \`${model}\` | ${total.calls} | ${(total.ms / 1000).toFixed(1)} s | ${total.input} | ${total.output} | ${cost(model, total)} |`,
    );
  }
  lines.push('', '_Tokens uit tellen ook de denktokens mee. Prijzen zijn standaardtarieven van de Claude API._', '');

  const outDir = path.resolve(serverRoot, 'scripts/output');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `vergelijking-${new Date().toISOString().replace(/[:.]/g, '-')}.md`);
  fs.writeFileSync(outFile, lines.join('\n'));

  console.log('\nTotaal:');
  for (const [model, total] of totals) {
    console.log(`  ${model}: ${cost(model, total)}, ${(total.ms / 1000).toFixed(1)} s`);
  }
  console.log(`\nVolledige vergelijking: ${outFile}`);
  await db.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});
