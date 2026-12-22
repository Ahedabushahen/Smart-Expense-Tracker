// Every limit in one place, so they are easy to read and change.
// They keep one person (or a bug) from running up a model bill, and keep requests a sane size.
export const limits = {
  // Per signed-in person (uid). Kept in memory, so a backend restart resets the counters.
  chatCallsPerMinute: 20,
  embedCallsPerMinute: 20,
  scanCallsPerMinute: 10,
  pdfCallsPerMinute: 15,
  // One chat answer can use several calls: one per tool step, plus the final answer.
  chatCallsPerDay: 300,
  embedTextsPerDay: 2000,
  scanCallsPerDay: 80,
  pdfCallsPerDay: 120,

  // The most the model may write in one call. Thinking tokens count towards this too.
  maxOutputTokens: 2048,
  modelTimeoutMs: 45_000,

  // Request sizes.
  maxUserMessageChars: 2000,
  maxAssistantMessageChars: 8000,
  maxMessages: 40,
  maxModelStepsPerTurn: 20,
  maxStepChars: 20_000,
  maxToolResultChars: 30_000,
  maxTools: 20,
  maxToolDescriptionChars: 800,
  maxToolSchemaChars: 4000,

  // Embeddings. The size must match firestore.rules and the Angular app.
  maxEmbedTexts: 50,
  maxEmbedTextChars: 2000,
  embeddingDimensions: 768,
};
