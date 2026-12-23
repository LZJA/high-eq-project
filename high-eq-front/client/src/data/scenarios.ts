import rawScenarios from "@shared/scenarios.json";

export interface ScenarioAvoidExample {
  text: string;
  why: string;
}

export interface ScenarioRecommendedReply {
  style: string;
  whenToUse: string;
  text: string;
}

export interface ScenarioPrinciple {
  title: string;
  detail: string;
}

export interface ScenarioFaqItem {
  question: string;
  answer: string;
}

export interface ScenarioGuide {
  slug: string;
  category: string;
  shortTitle: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string;
  intro: string;
  senderRole: string;
  incomingMessage: string;
  avoidExamples: ScenarioAvoidExample[];
  recommendedReplies: ScenarioRecommendedReply[];
  principles: ScenarioPrinciple[];
  faq: ScenarioFaqItem[];
  relatedSlugs: string[];
}

export const SCENARIO_GUIDES: ScenarioGuide[] = rawScenarios as ScenarioGuide[];

export function getScenarioBySlug(slug: string): ScenarioGuide | undefined {
  return SCENARIO_GUIDES.find((item) => item.slug === slug);
}

export function getRelatedScenarios(scenario: ScenarioGuide): ScenarioGuide[] {
  return scenario.relatedSlugs
    .map((slug) => getScenarioBySlug(slug))
    .filter((item): item is ScenarioGuide => Boolean(item));
}
