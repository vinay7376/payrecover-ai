import { env } from "../config/env.js";
import { RECOVERY_PLAYBOOKS } from "../data/recoveryPlaybooks.js";
import { Transaction } from "../models/Transaction.js";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "not", "but", "all", "can", "into", "when", "will", "than",
]);

export function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

function buildTermVector(tokens) {
  const vec = new Map();
  for (const t of tokens) {
    vec.set(t, (vec.get(t) || 0) + 1);
  }
  return vec;
}

export function cosineSimilarityMap(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, va] of a.entries()) {
    normA += va * va;
    if (b.has(k)) dot += va * b.get(k);
  }
  for (const vb of b.values()) normB += vb * vb;
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function cosineSimilarityArray(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Precompute playbook TF-IDF vectors once at startup
const docTokens = RECOVERY_PLAYBOOKS.map((doc) =>
  tokenize(
    `${doc.title} ${doc.category} ${(doc.tags || []).join(" ")} ${(doc.failureReasons || []).join(" ")} ${(doc.paymentMethods || []).join(" ")} ${doc.content}`,
  ),
);

const df = new Map();
for (const tokens of docTokens) {
  const unique = new Set(tokens);
  for (const tok of unique) df.set(tok, (df.get(tok) || 0) + 1);
}

const totalDocs = RECOVERY_PLAYBOOKS.length;
const idf = (tok) => Math.log((totalDocs + 1) / ((df.get(tok) || 0) + 1)) + 1;

const docTfIdfVectors = docTokens.map((tokens) => {
  const tf = buildTermVector(tokens);
  const weighted = new Map();
  for (const [tok, count] of tf.entries()) {
    weighted.set(tok, count * idf(tok));
  }
  return weighted;
});

let cachedDocEmbeddings = null;

async function getOpenAIEmbeddingVectors(queryText) {
  if (!env.openaiKey) return null;
  try {
    const { default: OpenAI } = await import("openai");
    const client = new OpenAI({ apiKey: env.openaiKey });
    if (!cachedDocEmbeddings) {
      const docInputs = RECOVERY_PLAYBOOKS.map(
        (d) => `${d.title}. ${d.category}. ${d.content}`,
      );
      const docResp = await client.embeddings.create({
        model: "text-embedding-3-small",
        input: docInputs,
      });
      cachedDocEmbeddings = docResp.data.map((item) => item.embedding);
    }
    const qResp = await client.embeddings.create({
      model: "text-embedding-3-small",
      input: queryText,
    });
    return {
      queryVec: qResp.data[0].embedding,
      docVecs: cachedDocEmbeddings,
    };
  } catch {
    return null;
  }
}

export function buildQueryText(t) {
  const parts = [
    t.failureReason,
    t.status,
    t.paymentMethod,
    t.scenario,
  ];
  if (t.customerHistory?.optedOut) parts.push("opted_out consent dnd stop suppress");
  if (t.recoveryWindowEndsAt && new Date(t.recoveryWindowEndsAt) < new Date()) {
    parts.push("expired window stale stop");
  }
  if ((t.amount || 0) >= env.highValueThreshold) {
    parts.push("high_value threshold escalation human review");
  }
  if ((t.retryCount || 0) >= env.maxRetries) {
    parts.push("max_retries repeated_failure cap limit blocked");
  }
  return parts.filter(Boolean).join(" ");
}

export function retrievePlaybooksLexical(queryText, t = null, topK = 3) {
  const qTokens = tokenize(queryText);
  const qTf = buildTermVector(qTokens);
  const qVec = new Map();
  for (const [tok, count] of qTf.entries()) {
    qVec.set(tok, count * idf(tok));
  }

  const scored = RECOVERY_PLAYBOOKS.map((doc, idx) => {
    let score = cosineSimilarityMap(qVec, docTfIdfVectors[idx]);
    // Domain metadata boosts for accurate fintech grounding
    if (t?.failureReason && doc.failureReasons?.includes(t.failureReason)) {
      score += 0.25;
    }
    if (t?.paymentMethod && doc.paymentMethods?.includes(t.paymentMethod)) {
      score += 0.08;
    }
    if (t?.customerHistory?.optedOut && doc.id === "PB_CONSENT_OPT_OUT") {
      score += 0.7;
    }
    if (
      t?.recoveryWindowEndsAt &&
      new Date(t.recoveryWindowEndsAt) < new Date() &&
      doc.id === "PB_RECOVERY_WINDOW"
    ) {
      score += 0.65;
    }
    if ((t?.amount || 0) >= env.highValueThreshold && doc.id === "PB_HIGH_VALUE_RISK") {
      score += 0.55;
    }
    if ((t?.retryCount || 0) >= env.maxRetries && doc.id === "PB_RETRY_CAP_POLICY") {
      score += 0.55;
    }

    return {
      id: doc.id,
      title: doc.title,
      category: doc.category,
      recommendedAction: doc.recommendedAction,
      snippet: doc.content,
      score: Math.min(0.99, Number(score.toFixed(3))),
    };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

export async function retrieveSimilarCases(t) {
  if (!t?.failureReason) {
    return { similarCount: 0, recoveredCount: 0, recoveryRate: 0, sampleIds: [] };
  }
  try {
    const query = {
      failureReason: t.failureReason,
      transactionId: { $ne: t.transactionId },
    };
    const similar = await Transaction.find(query)
      .select("transactionId recoveredAmount status paymentMethod amount")
      .limit(40)
      .lean();
    const similarCount = similar.length;
    const recoveredRows = similar.filter(
      (s) => (s.recoveredAmount || 0) > 0 || s.status === "RECOVERED",
    );
    const recoveredCount = recoveredRows.length;
    const sampleIds = recoveredRows
      .slice(0, 3)
      .map((s) => s.transactionId);
    return {
      similarCount,
      recoveredCount,
      recoveryRate: similarCount
        ? Number((recoveredCount / similarCount).toFixed(3))
        : 0,
      sampleIds,
    };
  } catch {
    return { similarCount: 0, recoveredCount: 0, recoveryRate: 0, sampleIds: [] };
  }
}

export async function retrieveContext(t, { topK = 3, includeSimilar = true } = {}) {
  const queryText = buildQueryText(t);
  let mode = "TF_IDF_HYBRID";
  let playbooks;

  const emb = await getOpenAIEmbeddingVectors(queryText);
  if (emb) {
    mode = "OPENAI_EMBEDDINGS";
    playbooks = RECOVERY_PLAYBOOKS.map((doc, idx) => ({
      id: doc.id,
      title: doc.title,
      category: doc.category,
      recommendedAction: doc.recommendedAction,
      snippet: doc.content,
      score: Number(
        Math.max(0, Math.min(0.99, cosineSimilarityArray(emb.queryVec, emb.docVecs[idx]))).toFixed(3),
      ),
    }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  } else {
    playbooks = retrievePlaybooksLexical(queryText, t, topK);
  }

  const similarCases = includeSimilar
    ? await retrieveSimilarCases(t)
    : { similarCount: 0, recoveredCount: 0, recoveryRate: 0, sampleIds: [] };

  return {
    mode,
    query: queryText,
    playbooks,
    similarCases,
  };
}

export function listPlaybooks() {
  return RECOVERY_PLAYBOOKS;
}
