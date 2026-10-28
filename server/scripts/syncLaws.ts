/**
 * Fetches the articles listed in src/knowledge/laws/catalog.ts from the
 * official Basiswettenbestand and writes them, verbatim, to
 * src/knowledge/laws/data.json.
 *
 *   npm run laws:sync              — the versions in force today
 *   npm run laws:sync -- 2027-01-01 — the versions in force on that date
 *
 * Run it periodically and review the diff: a changed article text means the
 * law changed and the explanations built on it need a jurist's look.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import { LAWS, type LawKey } from '../src/knowledge/laws/catalog.js';
import type { LawData } from '../src/knowledge/laws/types.js';

const SRU = 'https://zoekservice.overheid.nl/sru/Search';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/knowledge/laws/data.json');

type XmlNode = Record<string, unknown> & { ':@'?: Record<string, string> };

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '',
  trimValues: false,
});

function tagOf(node: XmlNode): string {
  return Object.keys(node).find((k) => k !== ':@')!;
}

function childrenOf(node: XmlNode): XmlNode[] {
  const value = node[tagOf(node)];
  return Array.isArray(value) ? (value as XmlNode[]) : [];
}

function plainText(node: XmlNode): string {
  if ('#text' in node) return String(node['#text']);
  return childrenOf(node).map(plainText).join('');
}

function* walk(nodes: XmlNode[]): Generator<XmlNode> {
  for (const node of nodes) {
    yield node;
    if (!('#text' in node)) yield* walk(childrenOf(node));
  }
}

const SKIP = new Set(['kop', 'meta-data', 'redactie', 'aanhef', 'tussenkop']);

/** The readable text of an article: paragraph numbers, list markers and
 * sentences, without headings or editorial metadata. */
function articleText(article: XmlNode): string {
  const lines: string[] = [];
  let prefix = '';
  const visit = (node: XmlNode) => {
    const tag = tagOf(node);
    if (SKIP.has(tag)) return;
    if (tag === 'lidnr') {
      prefix = `${plainText(node).trim()}. `;
      return;
    }
    if (tag === 'li.nr') {
      prefix += `${plainText(node).trim()} `;
      return;
    }
    if (tag === 'al') {
      const text = plainText(node).replace(/\s+/g, ' ').trim();
      if (text) lines.push(prefix + text);
      prefix = '';
      return;
    }
    childrenOf(node).forEach(visit);
  };
  childrenOf(article).forEach(visit);
  return lines.join('\n');
}

async function fetchText(url: string): Promise<string> {
  // The search service answers 406 unless XML is explicitly accepted.
  const response = await fetch(url, { headers: { accept: 'application/xml' } });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response.text();
}

/** Asks the SRU search service which version (toestand) of a law is in force
 * on `date`, and where its XML lives. */
async function currentVersion(bwbId: string, date: string): Promise<{ validFrom: string; xmlUrl: string }> {
  const query = `dcterms.identifier==${bwbId} and overheidbwb.geldigheidsdatum==${date}`;
  const xml = await fetchText(
    `${SRU}?operation=searchRetrieve&version=2.0&x-connection=BWB&maximumRecords=1&query=${encodeURIComponent(query)}`,
  );
  const validFrom = /<overheidbwb:geldigheidsperiode_startdatum>([^<]+)</.exec(xml)?.[1];
  const xmlUrl = /<overheidbwb:locatie_toestand>([^<]+)</.exec(xml)?.[1];
  if (!validFrom || !xmlUrl) throw new Error(`No version of ${bwbId} in force on ${date}`);
  return { validFrom, xmlUrl };
}

async function syncLaw(key: LawKey, date: string): Promise<LawData> {
  const law = LAWS[key];
  const { validFrom, xmlUrl } = await currentVersion(law.bwbId, date);
  const document = parser.parse(await fetchText(xmlUrl)) as XmlNode[];

  const articles: LawData['articles'] = {};
  for (const nr of law.articles) {
    const matches = [...walk(document)].filter((node) => {
      if (tagOf(node) !== 'artikel' || node[':@']?.status === 'vervallen') return false;
      const kop = childrenOf(node).find((child) => tagOf(child) === 'kop');
      const kopNr = kop && childrenOf(kop).find((child) => tagOf(child) === 'nr');
      return kopNr !== undefined && plainText(kopNr).trim() === nr;
    });
    if (matches.length !== 1) {
      throw new Error(`${law.title}: expected exactly one article ${nr}, found ${matches.length}`);
    }
    const article = matches[0];
    // The article's own reference sits in its direct meta-data; deeper ones
    // point at a single paragraph.
    const meta = childrenOf(article).find((child) => tagOf(child) === 'meta-data');
    const jci = meta && [...walk([meta])].find((node) => tagOf(node) === 'jci')?.[':@']?.verwijzing;
    const text = articleText(article);
    if (!text) throw new Error(`${law.title}: article ${nr} has no text`);
    articles[nr] = {
      citation: law.cite(nr),
      text,
      url: jci ? `https://wetten.overheid.nl/${jci}` : `https://wetten.overheid.nl/${law.bwbId}/${validFrom}`,
      inForceSince: article[':@']?.inwerking ?? validFrom,
    };
  }

  return { bwbId: law.bwbId, title: law.title, versionValidFrom: validFrom, sourceXml: xmlUrl, articles };
}

async function main() {
  const date = process.argv[2] ?? new Date().toISOString().slice(0, 10);
  const result: Record<string, LawData> = {};
  for (const key of Object.keys(LAWS) as LawKey[]) {
    result[key] = await syncLaw(key, date);
    console.log(`${LAWS[key].title}: version ${result[key].versionValidFrom}, ${Object.keys(result[key].articles).length} articles`);
  }
  await fs.writeFile(OUT, `${JSON.stringify({ syncedFor: date, laws: result }, null, 2)}\n`);
  console.log(`Wrote ${path.relative(process.cwd(), OUT)}`);
}

await main();
