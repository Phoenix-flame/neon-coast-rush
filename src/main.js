import { Game } from './Game.js?v=1.6.0';

const BUILD_VERSION = '1.6.0';

const $ = (id) => document.getElementById(id);

async function boot() {
  document.title = `Neon Coast Rush · ${BUILD_VERSION}`;
  const requiredIds = [
    'game-root', 'loading', 'loading-status', 'start-menu', 'start-button',
    'settings-button', 'fullscreen-button', 'resume-button', 'pause-button',
    'restart-button', 'race-again-button', 'quit-button', 'results-quit-button',
    'settings-panel', 'settings-close', 'quality-setting', 'difficulty-setting', 'sound-setting',
    'music-setting', 'shake-setting', 'sensitivity-setting', 'debug-setting',
    'build-version'
  ];
  const missingIds = requiredIds.filter((id) => !$(id));
  if (missingIds.length) {
    const message = `The page is missing required game elements: ${missingIds.map((id) => `#${id}`).join(', ')}. Serve the project root and use the supplied index.html.`;
    console.error(message);
    document.body.insertAdjacentHTML('beforeend', `<div class="startup-error">${message}</div>`);
    return;
  }

  const root = $('game-root');
  $('build-version').textContent = `BUILD ${BUILD_VERSION}`;
  const game = new Game(root);

  try {
    await game.initialize();
    window.neonCoastGame = game;
    $('loading')?.classList.add('hidden');
    $('start-menu')?.classList.remove('hidden');
  } catch (error) {
    console.error('Unable to initialize Neon Coast Rush:', error);
    const status = $('loading-status');
    if (status) status.textContent = `Unable to start: ${error.message}`;
    else document.body.insertAdjacentHTML('beforeend', `<div class="startup-error">Unable to start: ${error.message}</div>`);
    document.querySelector('.loader-ring')?.remove();
    return;
  }

  $('start-button').addEventListener('click', () => game.startRace());
  $('resume-button').addEventListener('click', () => game.resume());
  $('pause-button').addEventListener('click', () => game.pause());
  $('restart-button').addEventListener('click', () => game.restartRace());
  $('race-again-button').addEventListener('click', () => game.restartRace());
  $('quit-button').addEventListener('click', () => game.quitToMenu());
  $('results-quit-button').addEventListener('click', () => game.quitToMenu());

  const openSettings = () => {
    $('settings-panel').classList.remove('hidden');
    game.settingsWasPaused = game.state === 'paused';
  };
  $('settings-button').addEventListener('click', openSettings);
  $('pause-settings-button').addEventListener('click', openSettings);
  $('settings-close').addEventListener('click', () => {
    game.applySettings({
      quality: $('quality-setting').value,
      difficulty: +$('difficulty-setting').value,
      soundVolume: +$('sound-setting').value,
      musicVolume: +$('music-setting').value,
      cameraShake: +$('shake-setting').value,
      sensitivity: +$('sensitivity-setting').value,
      debug: $('debug-setting').checked
    });
    $('settings-panel').classList.add('hidden');
  });

  [['sound-setting','sound-output'],['music-setting','music-output'],['shake-setting','shake-output'],['sensitivity-setting','sensitivity-output']]
    .forEach(([input, output]) => $(input).addEventListener('input', () => $(output).value = `${Math.round(+$(input).value * 100)}%`));

  const fullscreen = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  $('fullscreen-button').addEventListener('click', fullscreen);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
