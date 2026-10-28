/** One article as published in the Basiswettenbestand, verbatim. */
export interface LawArticle {
  /** As it is cited in text, e.g. "7:670b BW". */
  citation: string;
  text: string;
  /** The article on wetten.overheid.nl (a JCI link to the version in force). */
  url: string;
  /** When the current wording of this article took effect. */
  inForceSince: string;
}

export interface LawData {
  bwbId: string;
  title: string;
  /** Start of the validity of the version of the whole law that was synced. */
  versionValidFrom: string;
  sourceXml: string;
  articles: Record<string, LawArticle>;
}

export interface LawsFile {
  /** The date the versions were in force on when they were synced. */
  syncedFor: string;
  laws: Record<string, LawData>;
}
