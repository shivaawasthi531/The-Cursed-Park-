const sdk = () => (window as any).CrazyGames?.SDK;
export const crazy = {
  async init() { try { await sdk()?.init(); } catch {} },
  start() { try { sdk()?.game.gameplayStart(); } catch {} },
  stop() { try { sdk()?.game.gameplayStop(); } catch {} },
  ad() {
    return new Promise<void>(done => {
      try {
        if (!sdk()) return done();
        sdk().ad.requestAd('midgame', { adFinished: () => done(), adError: () => done() });
      } catch { done(); }
    });
  },
};