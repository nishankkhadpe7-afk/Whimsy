import { setTimeout as delay } from 'node:timers/promises';
import { assetFor, render, settledState, transition } from './experience.js';
import { notice } from './ui.js';

export function makeRunner(store, log, sleep = delay) {
  const queues = new Map();
  const active = new Map();
  // Keep display edits and persisted state in order for each message.
  function serial(id, task) {
    const previous = queues.get(id) || Promise.resolve();
    const result = previous.then(task);
    const tail = result.catch(() => {});
    queues.set(id, tail);
    return result.finally(() => { if (queues.get(id) === tail) queues.delete(id); });
  }

  async function animate(i, entry, animation, controller) {
    const { id, rev } = entry;
    try {
      for (const [index, frame] of animation.frames.entries()) {
        await sleep(animation.interval, undefined, { signal: controller.signal });
        const advanced = await serial(id, async () => {
          const live = store.getSession(id);
          if (!live || live.rev !== rev || !live.state.run || controller.signal.aborted) return false;
          const state = { ...live.state, ...frame, run: index < animation.frames.length - 1 };
          const next = { ...live, state };
          await i.editReply(render(next, assetFor(live)));
          store.putSession(next);
          return true;
        });
        if (!advanced) return;
      }
    } catch (error) {
      if (error.name !== 'AbortError') log('Animation paused after an edit failed', error);
    } finally {
      if (active.get(id) === controller) active.delete(id);
    }
  }

  async function click(i, id, rev, action) {
    const entry = store.getSession(id);
    if (!entry || entry.userId !== i.user.id || (entry.messageId && entry.messageId !== i.message.id)) {
      return notice(i, 'This experience has expired or is reserved for someone else.');
    }
    await i.deferUpdate();
    return serial(id, async () => {
      let live = store.getSession(id);
      if (live?.pending?.rev === rev) {
        const { pending, ...previous } = live;
        live = { ...previous, ...pending };
        store.putSession(live);
      }
      if (!live || live.rev !== rev || (live.messageId && live.messageId !== i.message.id)) {
        return notice(i, 'That button has changed. Use the buttons currently shown.');
      }
      const recovered = live.state.run && !active.has(id);
      const seed = recovered || action.startsWith('x')
        ? { ...live, state: settledState(live.design, live.state) } : live;
      const result = transition(seed, action);
      if (!result) return notice(i, 'That action is unavailable here.');
      const { pending: _previousEdit, ...previous } = live;
      const update = { rev: rev + 1, state: result.state, messageId: i.message.id };
      const next = { ...previous, ...update };
      const oldAsset = assetFor(live);
      // Re-upload the one-shot GIF when the recipient explicitly asks to replay it.
      active.get(id)?.abort();
      store.putSession({ ...previous, pending: update });
      await i.editReply(render(next, live.design.base === 'gift' && action === 'replay' ? null : oldAsset));
      store.putSession(next);
      if (result.frames) {
        const controller = new AbortController();
        active.set(id, controller);
        void animate(i, next, result, controller);
      }
    });
  }

  return {
    click,
    stop() { for (const controller of active.values()) controller.abort(); },
    async drain() { await Promise.all(queues.values()); },
  };
}
