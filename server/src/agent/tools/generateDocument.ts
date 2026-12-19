import { z } from 'zod';
import { db } from '../../db.js';
import { runRules } from '../../rules/engine.js';
import type { CaseFacts } from '../../types.js';
import { createPendingAction } from '../actions.js';
import { callClaudeJSON } from '../claudeClient.js';
import { deadlineForPrompt, deadlineStatus, factsForPrompt } from '../factsText.js';
import { buildLetter, procedureForCase, procedureLabel } from '../letterFrame.js';
import {
  citationLabel,
  findUnsupportedCitations,
  formatSourcesForPrompt,
  legalSourcesForCase,
  toKnowledgeResult,
} from '../../knowledge/index.js';
import { ToolValidationError, type ToolDefinition } from './types.js';

const schema = z.object({
  caseId: z.string().min(1),
  documentType: z.literal('bezwaarschrift'),
});
type Input = z.infer<typeof schema>;

const letterSchema = z.object({
  paragraphs: z.array(z.string().trim().min(1).max(4000)).min(1).max(40),
});

export const generateDocumentTool: ToolDefinition<Input> = {
  name: 'generate_document',
  description:
    'Stel een concept-bezwaarschrift op, uitsluitend gebaseerd op gevalideerde feiten van de zaak en teruggevonden kennisbronnen. Weigert als er nog blokkerende validatiefouten of ontbrekende verplichte velden zijn — vraag dan eerst om die informatie. Het resultaat is altijd een concept dat de gebruiker apart moet goedkeuren; er wordt niets verzonden.',
  inputSchema: {
    type: 'object',
    properties: {
      caseId: { type: 'string' },
      documentType: { type: 'string', enum: ['bezwaarschrift'] },
    },
    required: ['caseId', 'documentType'],
  },
  validate(raw) {
    const result = schema.safeParse(raw);
    if (!result.success) throw new ToolValidationError(result.error.message);
    return result.data;
  },
  async handler(input) {
    const kase = await db.case.findUnique({ where: { id: input.caseId } });
    if (!kase) return { error: 'case_not_found' };

    const facts = (kase.facts as CaseFacts | null) ?? {};
    const ruleFlags = runRules(kase.caseType, facts);
    const blockingErrors = ruleFlags.filter((r) => r.severity === 'error');
    if (blockingErrors.length > 0) {
      return {
        generated: false,
        reason: 'blocking_rule_errors',
        ruleFlags: blockingErrors,
      };
    }

    const needsConfirmation = Object.entries(facts).filter(([, fact]) => fact.needsConfirmation);
    if (needsConfirmation.length > 0) {
      return {
        generated: false,
        reason: 'unconfirmed_fields',
        fields: needsConfirmation.map(([key]) => key),
      };
    }

    const authority = (facts.authority?.value as string) ?? 'de instantie';
    const sources = legalSourcesForCase(kase.caseType, facts, kase.userStatement ?? '');
    const procedure = procedureForCase(kase.caseType, facts, kase.userStatement ?? '');

    let body: string[];
    try {
      const raw = await callClaudeJSON<unknown>({
        tier: 'quality',
        system: `Je schrijft de kern van een formeel, feitelijk Nederlands bezwaar- of beroepschrift namens de gebruiker. Het doel is dat het besluit wordt vernietigd of verlaagd. Gebruik UITSLUITEND de gegeven feiten, het verweer van de gebruiker en de kennisbronnen.

De briefkop en het slot worden automatisch toegevoegd. Schrijf daarom ALLEEN de alinea's van de brief zelf: begin met de alinea "Hierbij stel ik ... in" en eindig met je verzoek. Schrijf geen afzender, adres, plaats en datum, "Aan", "Betreft", kenmerkregel, aanhef ("Geachte ..."), groet, handtekening of lijst van bijlagen.

Opbouw:
1. Benoem het besluit (instantie, kenmerk, datum, bedrag) en dat je er bezwaar of beroep tegen instelt.
2. De kern van de brief is het VERWEER VAN DE GEBRUIKER. Werk dat uit als de hoofdgrond: schrijf het concreet en stellig in de eerste persoon ("Op het moment van ... gold ..."), leg uit waarom het besluit daardoor onjuist is, en trek die conclusie expliciet (bijvoorbeeld: met de werkelijk geldende maximumsnelheid was er geen overtreding).
3. Heeft de gebruiker bewijs, verwijs er dan naar als bijlage ("[bijlage: ...]"). Heeft de gebruiker geen bewijs, verzoek dan de instantie om de stukken die de vaststelling moeten dragen (zoals foto's, meetgegevens of registraties), als aanvullende grond.
4. Sluit af met een duidelijk verzoek: vernietig het besluit (of verlaag het bedrag), en eventueel om gehoord te worden.

Strikte regels:
- De gegevens uit het besluit zijn de STELLING VAN DE INSTANTIE, geen vaststaand feit. Schrijf "volgens de beschikking" of "de beschikking gaat uit van". Presenteer wat de gebruiker betwist (bijvoorbeeld de geldende maximumsnelheid) NOOIT als feit.
- Schrijf nooit iets dat de overtreding erkent, bevestigt of verzwaart, zoals "ook de gecorrigeerde snelheid ligt boven de toegestane snelheid", "op dit traject geldt 100 km/u" of "ik begrijp dat dit de vaststelling niet ongeldig maakt". Geen toegevingen, ook niet gedeeltelijk of uit beleefdheid. Vraag niet om "heroverweging van het bedrag" als dat kan leiden tot een hoger bedrag.
- Voeg geen eigen feiten toe en verzin geen verweer dat de gebruiker niet heeft gevoerd. Heeft de gebruiker geen verweer gegeven, baseer de brief dan op het ontbreken van onderbouwing en het verzoek om de stukken, zonder iets toe te geven.
- Noem een datum alleen met de omschrijving die erbij staat. Noem een datum niet de "dagtekening" van het besluit als dat er niet bij staat.
- Verzin geen wetsartikelen of bezwaargronden die niet in de meegegeven kennis staan.
- Verwijs naar een wetsartikel uit de kennisbronnen alleen wanneer het een argument van de gebruiker of het verzoek om stukken inhoudelijk ondersteunt. Schrijf de verwijzing gewoon in de lopende tekst ZONDER blokhaken, bijvoorbeeld "op grond van artikel 7:2 Awb". Gebruik de wet-afkorting zoals in de kennisbronnen. Noem nooit een artikel dat niet in de kennisbronnen staat.
- Geef de inhoud van een artikel alleen weer zoals het er letterlijk staat. Rek de betekenis niet op en schrijf een artikel niet iets toe wat er niet in staat (zoals een regel over betalen via een app als die er niet letterlijk in staat).
- Schrijf geen zinnen over de brief zelf met een wetsartikel erbij (zoals "dit beroepschrift bevat de gronden als bedoeld in artikel 6:5 Awb"). Vormvereisten vul je in door ze te doen, niet door ze te benoemen.
- Gebruik de naam van de procedure (bezwaar of administratief beroep) en de instantie zoals de kennisbronnen die noemen.
- Als er geen relevante kennisbron is meegegeven, noem dan geen specifieke wettelijke grondslag; vraag om vernietiging op grond van het verweer en de feitelijke onjuistheid.
- Is de termijn verstreken of mogelijk verstreken, voeg dan direct na de eerste alinea een alinea toe die begint met "[alleen opnemen als de termijn verstreken is]". Vraag daarin de instantie het bezwaar of beroep toch te behandelen omdat de indiener redelijkerwijs niet in verzuim is geweest, verwijs naar artikel 6:11 Awb als dat in de kennisbronnen staat, en gebruik [reden te late indiening] als invulveld. Verzin zelf geen reden. Loopt de termijn nog, schrijf dan niets over de termijn.
- Heb je in de tekst een gegeven nodig dat je niet hebt, gebruik dan een invulveld met de juiste naam, zoals [kenteken]. Gebruik nooit [naam] voor iets anders dan de naam.
- Persoonsgegevens (naam, adres, geboortedatum, geboorteplaats, bankrekeningnummer, kenteken) en het kenmerk staan al in de briefkop. Herhaal ze niet in de tekst.
- Verwijs naar bewijs met "[bijlage: omschrijving]" als zelfstandig naamwoord in de zin, bijvoorbeeld "Ik voeg [bijlage: de betalingsbevestiging uit de app] bij." Zet in de omschrijving geen andere blokhaken. De kopie van het besluit wordt automatisch als bijlage toegevoegd.
Antwoord als JSON: {"paragraphs": string[]} — elke alinea van de kern een apart element.`,
        content: `Gegevens uit het besluit (stelling van de instantie):\n${factsForPrompt(facts)}\n\nVerweer van de gebruiker (de kern van de brief):\n${
          kase.userStatement?.trim() || 'De gebruiker heeft geen eigen verweer opgegeven.'
        }\n\nHeeft de gebruiker aanvullend bewijs: ${
          kase.hasEvidence === true ? 'ja' : kase.hasEvidence === false ? 'nee' : 'onbekend'
        }\n\n${deadlineForPrompt(facts)}\n\nRelevante kennisbronnen:\n${
          sources.length > 0
            ? formatSourcesForPrompt(sources)
            : 'Geen relevante kennisbron gevonden — noem geen specifieke wettelijke termijn of grondslag.'
        }\n\nProcedure: ${procedureLabel(procedure)}.\n\nSchrijf de kern van het ${
          procedure === 'administratief_beroep' ? 'beroepschrift' : 'bezwaarschrift'
        } als losse alinea's.`,
        maxTokens: 1200,
      });
      body = letterSchema.parse(raw).paragraphs;
    } catch (error) {
      return { generated: false, reason: 'generation_failed', message: (error as Error).message };
    }

    const { paragraphs, attachments } = buildLetter({ procedure, facts, body });
    const knowledge = sources.map(toKnowledgeResult);
    // Articles the letter mentions that it was not given: the jurist sees
    // these as a warning before filing.
    const citationWarnings = findUnsupportedCitations(paragraphs.join('\n'), sources);
    const citedArticles = sources
      .map((entry) => citationLabel(entry))
      .filter((label): label is string => label !== null && paragraphs.some((p) => p.includes(label)));

    const action = await createPendingAction(input.caseId, 'prepare_objection', {
      recipient: authority,
      paragraphs,
      usedFacts: Object.keys(facts),
      usedKnowledge: knowledge.map((k) => ({
        title: k.title,
        sourceUrl: k.sourceUrl,
        ...(k.law ? { law: k.law, article: k.article } : {}),
        verified: k.verified ?? false,
      })),
      citedArticles,
      citationWarnings,
      deadline: deadlineStatus(facts),
      procedure,
      attachments,
    });

    return { generated: true, actionId: action.id, paragraphs, sources: knowledge, citationWarnings };
  },
};
