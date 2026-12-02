// AI-native engineering roles: engineers who build with AI agents, or build AI features as
// product engineers. The title decides; job texts mention AI tools in hundreds of ordinary
// vacancies, so only an explicit "AI-native engineer" or "agentic coding" there counts.

/** Stack tag of an AI-native role, so it is shown and searched like a technology. */
export const AI_NATIVE = "AI-native";

const WORK = String.raw`(?:engineer(?:ing)?|developer|development|інженер|розробник)`;
const TITLE = new RegExp(
  String.raw`\bAI[- ](?:native|first|augmented|driven|assisted|enabled)\b` +
    String.raw`|\b(?:AI|gen(?:erative)?[- ]?AI|LLM|agentic)\b(?:[ ,/&-]+[\w.+#-]+){0,2}[ ,/&-]+${WORK}(?![\w])`,
  "i",
);
const PHRASE = new RegExp(String.raw`\bAI[- ](?:native|first|augmented)(?: [\w-]+){0,2} ${WORK}(?![\w])|\bagentic (?:coding|engineering|development)\b`, "i");
/** Machine learning, data, teaching and similar roles that only share the word "AI". */
const OTHER = /\b(?:ML|machine learning|MLOps|data|research(?:er)?|scientist|infrastructure|hardware|robotics|voice|vision|quality|QA|trainer|auditor|tutor|architect|devops)\b|викладач|автор|курс|assistant\b/i;

/** The title names an AI-native engineering role. */
export const aiNativeTitle = (title: string): boolean => !OTHER.test(title) && TITLE.test(title);

/** The title or the job text names an AI-native engineering role. */
export const isAiNative = (title: string, description: string): boolean => !OTHER.test(title) && (TITLE.test(title) || PHRASE.test(description));
