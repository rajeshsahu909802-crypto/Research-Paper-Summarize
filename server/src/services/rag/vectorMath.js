export const FIELD_RETRIEVAL_QUERIES = Object.freeze({
  objective:
    'research objective problem statement research question hypothesis purpose goal abstract introduction',
  methodology:
    'methodology methods experimental setup dataset participants sample size architecture algorithm tools procedure',
  findings:
    'results findings performance accuracy metrics statistics p-value observations experiments tables evaluation',
  limitations:
    'limitations threats to validity weaknesses constraints caveats future work bias small sample',
  takeaways:
    'conclusion key takeaways implications contributions main findings summary significance',
});

export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function rankChunksByVector(chunks, queryEmbedding, { paperId, userId, topK = 5 } = {}) {
  const targetPaper = paperId ? String(paperId) : null;
  const targetUser = userId ? String(userId) : null;

  return chunks
    .filter((chunk) => {
      if (targetPaper && String(chunk.paperId) !== targetPaper) return false;
      if (targetUser && String(chunk.userId) !== targetUser) return false;
      return Array.isArray(chunk.embedding) && chunk.embedding.length > 0;
    })
    .map((chunk) => ({
      chunkIndex: chunk.chunkIndex,
      section: chunk.section,
      page: chunk.page,
      text: chunk.text,
      score: cosineSimilarity(queryEmbedding, chunk.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
