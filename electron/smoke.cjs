'use strict';
/** Packaged-app smoke: loads the real window; launch 1 clicks Quick Play → Rush → Nexus → Deploy into a Rush arena, launch 2 starts a Fracture Tactics story and reaches its map, launch 3 (KYNT_SMOKE_MODE=legends) starts a Fracture Legends duel and reaches the table. Waits for the Phaser canvas, records any failed/404 request and renderer console error, checks the page has no Node and no QA hook, and that localStorage written by launch 1 is visible to launch 2 (KYNT_USER_DATA). Prints one JSON line; exits non-zero on failure. */
const MARK = 'kyntraze-smoke-marker';
exports.run = (win, app) => {
  const failed = [],
    errors = [];
  win.webContents.session.webRequest.onCompleted(d => {
    if (d.statusCode >= 400) failed.push(`${d.statusCode} ${d.url}`);
  });
  win.webContents.session.webRequest.onErrorOccurred(d => {
    failed.push(`${d.error} ${d.url}`);
  });
  win.webContents.on('console-message', (_e, level, msg) => {
    if (level >= 3) errors.push(msg);
  });
  const done = (r, code) => {
    console.log('SMOKE ' + JSON.stringify(r));
    app.exit(code);
  };
  const t0 = Date.now();
  let had,
    readyAt = 0;
  const js = code => win.webContents.executeJavaScript(code);
  const poll = async () => {
    try {
      if (had === undefined)
        had = await js(
          `(() => { let v = null; try { v = localStorage.getItem(${JSON.stringify(MARK)}); localStorage.setItem(${JSON.stringify(MARK)}, 'ok'); } catch (e) {} return v; })()`,
        );
      const s = await js(
        `(() => ({ canvas: !!document.querySelector('canvas') && !!document.querySelector('[data-testid=hud]'), play: !!document.querySelector('[data-testid=play-button]'), start: !!document.querySelector('[data-testid=start-run]'), title: document.title, origin: location.origin, qa: typeof window.__KYNT_QA__, node: typeof require + '/' + typeof process }))()`,
      );
      const legends = process.env.KYNT_SMOKE_MODE === 'legends',
        conv = process.env.KYNT_SMOKE_MODE === 'convergence',
        tactics = !legends && !conv && had === 'ok';
      if (legends) {
        await js(
          `(() => { for (const id of ['lg-mulligan-ok', 'lg-start', 'lg-deck-kai', 'lg-duel-open', 'legends-button', 'quick-legends', 'quick-play-button']) { const b = document.querySelector('[data-testid=' + id + ']'); if (b && !b.disabled) { b.click(); return; } } })()`,
        );
        s.canvas = await js(
          `!!document.querySelector('[data-testid=lg-duel] canvas') && !document.querySelector('[data-testid=lg-mulligan]') && !!window.document.querySelector('[data-testid^=lg-hand-]')`,
        );
      } else if (conv) {
        await js(
          `(() => { for (const id of ['cv-online-btn', 'convergence-button', 'quick-convergence', 'quick-play-button']) { const b = document.querySelector('[data-testid=' + id + ']'); if (b) { b.click(); return; } } })()`,
        );
        s.canvas = await js(
          `!!document.querySelector('[data-testid=cv-ol-connect]') && !!document.querySelector('[data-testid=cv-ol-host]')`,
        );
      } else if (tactics) {
        await js(
          `(() => { for (const id of ['tx-chapter-go', 'tx-story-skip', 'tx-new-confirm', 'tx-newgame', 'tactics-button', 'quick-tactics', 'quick-play-button']) { const b = document.querySelector('[data-testid=' + id + ']'); if (b) { b.click(); return; } } })()`,
        );
        s.canvas = await js(
          `!!document.querySelector('[data-testid=tx-world] canvas') && !document.querySelector('[data-testid=tx-story], [data-testid=tx-chapter]')`,
        );
      } else if (!s.canvas)
        await js(
          `(() => { for (const id of ['nexus-deploy', 'start-run', 'play-button', 'quick-rush', 'quick-play-button']) { const b = document.querySelector('[data-testid=' + id + ']'); if (b) { b.click(); return; } } })()`,
        );
      if (s.canvas && !readyAt) readyAt = Date.now();
      if ((readyAt && Date.now() - readyAt > 5000) || Date.now() - t0 > 40000) {
        const ok = s.canvas && failed.length === 0 && errors.length === 0 && s.qa === 'undefined' && s.node === 'undefined/undefined';
        return done(
          {
            ok,
            mode: legends ? 'legends' : conv ? 'convergence' : tactics ? 'tactics' : 'rush',
            ...s,
            had,
            failed,
            errors: errors.slice(0, 5),
            ms: Date.now() - t0,
          },
          ok ? 0 : 1,
        );
      }
    } catch {
      /* page not ready yet */
    }
    setTimeout(poll, 500);
  };
  win.webContents.once('did-finish-load', () => setTimeout(poll, 800));
  setTimeout(() => done({ ok: false, reason: 'timeout', failed, errors }, 1), 60000);
};
