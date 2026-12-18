import { ChatTool, ChatToolRegistry, defineTool } from './chat-tool';

describe('ChatToolRegistry', () => {
  const echo = defineTool(
    {
      name: 'echo',
      description: 'Repeats a word.',
      parameters: {
        type: 'object',
        properties: { word: { type: 'string', description: 'The word.' } },
        required: ['word'],
      },
    },
    async (args) => ({ said: args['word'] as string }),
  );

  it('lists definitions without exposing run', () => {
    const [definition] = new ChatToolRegistry([echo]).definitions();

    expect(definition.name).toBe('echo');
    expect(definition.description).toBe('Repeats a word.');
    expect(definition.parameters.required).toEqual(['word']);
    expect('run' in definition).toBe(false);
  });

  it('runs a registered tool', async () => {
    expect(await new ChatToolRegistry([echo]).run('echo', { word: 'hi' })).toEqual({
      ok: true,
      result: { said: 'hi' },
    });
  });

  it('returns a clear error result for an unknown tool name', async () => {
    const result = await new ChatToolRegistry([echo]).run('delete_everything', {});

    expect(result).toEqual({ ok: false, error: 'There is no tool called "delete_everything".' });
  });

  it('turns wrong arguments into an error result instead of a crash', async () => {
    const registry = new ChatToolRegistry([echo]);

    expect(await registry.run('echo', {})).toEqual({ ok: false, error: 'The argument "word" is required.' });
    expect(await registry.run('echo', { word: 5 })).toEqual({
      ok: false,
      error: 'The argument "word" must be text.',
    });
  });

  it('turns a tool that throws into an error result', async () => {
    const broken: ChatTool = {
      name: 'broken',
      description: 'Always fails.',
      parameters: { type: 'object', properties: {} },
      run: () => Promise.reject(new Error('disk on fire')),
    };

    expect(await new ChatToolRegistry([broken]).run('broken', {})).toEqual({
      ok: false,
      error: 'disk on fire',
    });
  });

  it('does not let a missing tool name reach a property of Object', async () => {
    const result = await new ChatToolRegistry([echo]).run('constructor', {});

    expect(result.ok).toBe(false);
  });
});
