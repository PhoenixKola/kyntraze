import Phaser from 'phaser';

/** Phaser 4.2's VisibilityHandler (added in Game#start, right after READY) puts a document `visibilitychange` listener that `game.destroy()` never removes, so every
 *  destroyed game stayed referenced. The listener is recorded while the game starts and removed with the game. */
export function makeGame(config: Phaser.Types.Core.GameConfig): Phaser.Game {
  const added: [string, EventListenerOrEventListenerObject][] = [],
    add = document.addEventListener;
  const spy = function (this: Document, type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) {
    if (type.endsWith('visibilitychange')) added.push([type, fn]);
    return add.call(this, type, fn, opts);
  } as typeof document.addEventListener;
  const restore = () => {
    if (document.addEventListener === spy) document.addEventListener = add;
  };
  document.addEventListener = spy;
  let game: Phaser.Game;
  try {
    game = new Phaser.Game(config);
  } catch (e) {
    restore();
    throw e;
  }
  game.events.once(Phaser.Core.Events.READY, () => queueMicrotask(restore)); // Game#start runs synchronously after READY
  game.events.once(Phaser.Core.Events.DESTROY, () => {
    restore();
    for (const [t, f] of added) document.removeEventListener(t, f, false);
  });
  return game;
}
