// A last safety net on the model's final text. The prompt already tells the model to keep its
// instructions and the key private; this makes sure that even a model that gets tricked cannot print them.

export const withheldReply = "I can't share that, but I'm happy to help with your expenses.";

// A run of this many characters copied from the system prompt counts as revealing it.
// It is long enough that normal answers never match by accident.
const leakWindow = 60;

/**
 * Returns `text` unchanged, or `withheldReply` when the text contains a secret (such as the API key)
 * or a long piece copied from the system prompt.
 */
export function guardReply(text, { system = '', secrets = [] } = {}) {
  const reply = squash(text);

  if (secrets.some((secret) => secret.length >= 8 && text.includes(secret))) {
    return withheldReply;
  }

  // Budget plans tells the model what to say to the person. Matching that section would block real help
  // (for example a save-money plan that repeats the advice disclaimer).
  const prompt = squash(stripSpeakableSections(system));
  for (let start = 0; start + leakWindow <= reply.length; start += 1) {
    if (prompt.includes(reply.slice(start, start + leakWindow))) {
      return withheldReply;
    }
  }

  return text;
}

/** Drops prompt sections that are meant to shape user-facing wording, not to stay secret. */
function stripSpeakableSections(system) {
  return system.replace(/\nBudget plans\n[\s\S]*?(?=\nSafety\n|$)/i, '\n');
}

function squash(text) {
  return text.replace(/\s+/g, ' ').toLowerCase();
}
