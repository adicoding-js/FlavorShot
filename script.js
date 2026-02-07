// flavorshot - raccoon heist thing
// cool level editor

const { Engine, Render, Runner, World, Bodies, Body, Constraint, Mouse, MouseConstraint, Events, Composite } = Matter;

// config stuff

const CONFIG = {
    SLING: { x: 180, radius: 30, maxStretch: 130, minPull: 25, power: 0.19 },
    PHYSICS: { gravity: 1, restitution: 0.5, friction: 0.6 },
    COLORS: {
        ground: '#2E7D32',
        sky: ['#87CEEB', '#B8E4F0', '#E0F4FF'],
        block: { fill: '#FFB300', stroke: '#FF8F00' },
        cookie: '#D32F2F'
    }
};

// types of blocks
const BLOCK_TYPES = {
    wood: {
        name: 'Wood', icon: '🪵', width: 60, height: 25,
        fill: '#8B4513', stroke: '#5D3A1A',
        density: 0.003, friction: 0.8, restitution: 0.2
    },
    wood_tower: {
        name: 'Wood Pillar', icon: '🏛️', width: 25, height: 60,
        fill: '#8B4513', stroke: '#5D3A1A',
        density: 0.003, friction: 0.8, restitution: 0.2
    },
    stone: {
        name: 'Stone', icon: '🪨', width: 60, height: 25,
        fill: '#696969', stroke: '#4A4A4A',
        density: 0.008, friction: 0.9, restitution: 0.1
    },
    stone_tower: {
        name: 'Stone Pillar', icon: '🗿', width: 25, height: 60,
        fill: '#696969', stroke: '#4A4A4A',
        density: 0.008, friction: 0.9, restitution: 0.1
    },
    ice: {
        name: 'Ice', icon: '🧊', width: 60, height: 25,
        fill: '#87CEEB', stroke: '#5FADD6',
        density: 0.002, friction: 0.1, restitution: 0.4
    },
    ice_tower: {
        name: 'Ice Pillar', icon: '🧊', width: 25, height: 60,
        fill: '#87CEEB', stroke: '#5FADD6',
        density: 0.002, friction: 0.1, restitution: 0.4
    },
    glass: {
        name: 'Glass', icon: '🔲', width: 60, height: 25,
        fill: 'rgba(200, 230, 255, 0.6)', stroke: '#A0C4E8',
        density: 0.001, friction: 0.3, restitution: 0.3
    },
    glass_tower: {
        name: 'Glass Pillar', icon: '🔳', width: 25, height: 60,
        fill: 'rgba(200, 230, 255, 0.6)', stroke: '#A0C4E8',
        density: 0.001, friction: 0.3, restitution: 0.3
    }
};

// saved settings
const Settings = {
    resolution: 100,
    sound: true,
    gridSize: 40,
    snapToGrid: true,
    showTrajectory: true,
    masterVolume: 80,
    musicVolume: 70,
    sfxVolume: 80,

    load() {
        const saved = localStorage.getItem('fs_settings');
        if (saved) Object.assign(this, JSON.parse(saved));
    },
    save() {
        localStorage.setItem('fs_settings', JSON.stringify({
            resolution: this.resolution,
            sound: this.sound,
            gridSize: this.gridSize,
            snapToGrid: this.snapToGrid,
            showTrajectory: this.showTrajectory,
            masterVolume: this.masterVolume,
            musicVolume: this.musicVolume,
            sfxVolume: this.sfxVolume
        }));
    }
};
Settings.load();

const ASSETS = {
    racoons: ['assets/racoon.png', 'assets/racoon1.png', 'assets/racoon2.png'],
    cookie: 'assets/cookie.svg',
    slingshot: 'assets/slingshot.png'
};

// the raccoons
const RACOONS = [
    { name: 'Chef', ability: 'EXPLODE', desc: '💥 Auto-explodes on impact!', color: '#FF5722', scale: 0.11 },
    { name: 'Scout', ability: 'SPEED', desc: '⚡ Tap for speed boost!', color: '#2196F3', scale: 0.7 },
    { name: 'Tank', ability: 'HEAVY', desc: '🪨 Massive destruction!', color: '#795548', scale: 0.11 }
];

// game state
class GameState {
    constructor() {
        this.reset();
    }
    reset() {
        this.screen = 'menu';
        this.score = 0;
        this.cookies = [];
        this.blocks = [];
        this.queue = [0, 1, 2];
        this.current = 0;
        this.state = 'idle';
        this.dragging = false;
        this.abilityUsed = false;
        this.paused = false;
        this.isEditorTest = false;
    }
}

const game = new GameState();
let engine, render, runner, world, racoon, band, mouseConstraint;

// loading pics 
const images = {};
const preloadAssets = () => {
    ASSETS.racoons.forEach((src, i) => {
        images[`racoon${i}`] = new Image();
        images[`racoon${i}`].src = src;
    });

    images.cookie = new Image();
    images.cookie.src = ASSETS.cookie;
    images.slingshot = new Image();
    images.slingshot.src = ASSETS.slingshot;
};
preloadAssets();

// sound stuff

const AudioManager = {
    music: {
        menu: null,
        game: null,
        editor: null
    },
    sfx: {
        throw: null,
        cookie: null,
        ui: null,
        broken: null
    },
    currentMusic: null,

    init() {
        // music - preload for faster playback
        this.music.menu = new Audio('assets/MainMenuMusic.mp3');
        this.music.menu.loop = true;
        this.music.menu.preload = 'auto';
        this.music.game = new Audio('assets/GameScreenMusic.mp3');
        this.music.game.loop = true;
        this.music.game.preload = 'auto';
        this.music.editor = new Audio('assets/EditorScreenMusic.mp3');
        this.music.editor.loop = true;
        this.music.editor.preload = 'auto';

        // sound effects - preload
        this.sfx.throw = new Audio('assets/RacoonThrow.wav');
        this.sfx.throw.preload = 'auto';
        this.sfx.cookie = new Audio('assets/pickupCookie.wav');
        this.sfx.cookie.preload = 'auto';
        this.sfx.ui = new Audio('assets/UISelect.wav');
        this.sfx.ui.preload = 'auto';
        this.sfx.broken = new Audio('assets/BrokenTowers.wav');
        this.sfx.broken.preload = 'auto';

        // force browser to start loading
        Object.values(this.music).forEach(audio => { if (audio) audio.load(); });
        Object.values(this.sfx).forEach(audio => { if (audio) audio.load(); });

        this.applyVolumes();
    },

    applyVolumes() {
        const masterVol = Settings.masterVolume / 100;
        const musicVol = (Settings.musicVolume / 100) * masterVol;
        const sfxVol = (Settings.sfxVolume / 100) * masterVol;

        // music vol - editor gets 1.5x boost
        Object.entries(this.music).forEach(([key, audio]) => {
            if (audio) {
                let vol = Settings.sound ? musicVol : 0;
                if (key === 'editor') vol = Math.min(vol * 1.5, 1);
                audio.volume = vol;
            }
        });

        // sfx vol
        Object.values(this.sfx).forEach(audio => {
            if (audio) audio.volume = Settings.sound ? sfxVol : 0;
        });
    },

    playMusic(track) {
        if (!Settings.sound) return;

        // stop music
        if (this.currentMusic) {
            this.currentMusic.pause();
            this.currentMusic.currentTime = 0;
        }

        // play track
        if (this.music[track]) {
            this.music[track].play().catch(() => { });
            this.currentMusic = this.music[track];
        }
    },

    stopMusic() {
        if (this.currentMusic) {
            this.currentMusic.pause();
            this.currentMusic.currentTime = 0;
            this.currentMusic = null;
        }
    },

    playSFX(name) {
        if (!Settings.sound) return;
        if (this.sfx[name]) {
            this.sfx[name].currentTime = 0;
            this.sfx[name].play().catch(() => { });
        }
    }
};

// ui garbage
const createUI = () => {
    document.body.innerHTML = `
        <div id="menu-screen" class="screen active">
            <div class="menu-frame">
                <div class="frame-left"></div>
                <div class="frame-right"></div>
                <div class="frame-top"></div>
                <div class="frame-bottom"></div>
            </div>
            
            <div class="menu-decor decor-cookie c1">🍪</div>
            <div class="menu-decor decor-cookie c2">🍪</div>
            <div class="menu-decor decor-cookie c3">🍪</div>
            <div class="menu-decor decor-cookie c4">🍪</div>
            
            <div class="side-panel left">
                <button class="wood-icon-btn" onclick="Game.showInfo()">ℹ️</button>
                <button class="wood-icon-btn" onclick="Game.toggleSound()">🔊</button>
                <button class="wood-icon-btn" onclick="Game.openSettings()">⚙️</button>
            </div>
            
            <div class="side-panel right">
                <button class="wood-icon-btn" onclick="alert('🦝 Raccoon Gallery coming soon!')">🦝</button>
                <button class="wood-icon-btn" onclick="alert('🍪 Cookie Collection coming soon!')">🍪</button>
                <button class="wood-icon-btn" onclick="Game.openSettings()">⚙️</button>
            </div>
            
            <div class="bottom-panel">
                <button class="wood-label-btn" onclick="alert('🏆 Ranking feature coming soon!')">
                    <span class="btn-icon">🏆</span>
                    <span class="btn-label">Ranking</span>
                </button>
                <button class="wood-label-btn" onclick="alert('📊 Leaderboard feature coming soon!')">
                    <span class="btn-icon">📊</span>
                    <span class="btn-label">Leaderboard</span>
                </button>
            </div>
            
            <div class="menu-content">
                <div class="logo-container">
                    <h1 class="logo">FlavorShot</h1>
                    <p class="logo-sub">GET THOSE COOKIES!!</p>
                    <span class="title-raccoon">🦝</span>
                </div>
                
                <div class="menu-buttons">
                    <button class="wood-btn" onclick="Game.start()">
                        <span class="btn-icon">🦝</span>
                        <span>PLAY</span>
                    </button>
                    <button class="wood-btn" onclick="Game.editor()">
                        <span class="btn-icon">⚙️</span>
                        <span>Level Editor</span>
                        <span class="btn-icon">🔧</span>
                    </button>
                </div>
            </div>
        </div>


        <div id="game-screen" class="screen">
            <div id="game-canvas"></div>
            
            <div class="game-hud">
                <div class="hud-left">
                    <div class="racoon-panel">
                        <div class="panel-title">Next Up</div>
                        <div class="racoon-queue" id="racoon-queue"></div>
                    </div>
                    <div class="ability-badge" id="ability-badge"></div>
                </div>
                
                <div class="hud-center">
                    <button class="pause-btn" onclick="Game.togglePause()">
                        <div class="pause-bar"></div>
                        <div class="pause-bar"></div>
                    </button>
                    <div class="instruction-box" id="instruction-box">
                        Pull the raccoon back and release to launch!
                    </div>
                </div>
                
                <div class="hud-right">
                    <div class="stat-card">
                        <div class="stat-icon">⭐</div>
                        <div class="stat-info">
                            <span class="stat-label">Score</span>
                            <span class="stat-value" id="score-display">0</span>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon">🍪</div>
                        <div class="stat-info">
                            <span class="stat-label">Cookies</span>
                            <span class="stat-value" id="cookie-display">0</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div id="editor-screen" class="screen">
            <div id="editor-canvas"></div>
            
            <div class="editor-toolbar">
                <button class="tool-btn back" onclick="Game.menu()">← Menu</button>
                <div class="toolbar-divider"></div>
                <button class="tool-btn save" onclick="Editor.save()">💾 Save</button>
                <button class="tool-btn" onclick="Editor.toggleList()">📂 Load</button>
                <button class="tool-btn" onclick="Editor.exportJSON()">📤 Export</button>
                <button class="tool-btn" onclick="Editor.importJSON()">📥 Import</button>
                <div class="toolbar-divider"></div>
                <button class="tool-btn" onclick="Editor.undo()">↩️ Undo</button>
                <button class="tool-btn" onclick="Editor.clear()">🗑️ Clear</button>
                <div class="toolbar-divider"></div>
                <button class="tool-btn test" onclick="Editor.test()">▶️ Test Level</button>
            </div>
            
            <div class="editor-palette">
                <div class="palette-section">
                    <div class="palette-title">Blocks</div>
                    <div class="palette-grid">
                        <button class="palette-btn active" id="tool-wood" onclick="Editor.setTool('wood')" title="Wood Block">
                            <span class="palette-icon">🪵</span>
                            <span class="palette-label">Wood</span>
                        </button>
                        <button class="palette-btn" id="tool-stone" onclick="Editor.setTool('stone')" title="Stone Block">
                            <span class="palette-icon">🪨</span>
                            <span class="palette-label">Stone</span>
                        </button>
                        <button class="palette-btn" id="tool-ice" onclick="Editor.setTool('ice')" title="Ice Block">
                            <span class="palette-icon">🧊</span>
                            <span class="palette-label">Ice</span>
                        </button>
                        <button class="palette-btn" id="tool-glass" onclick="Editor.setTool('glass')" title="Glass Block">
                            <span class="palette-icon">🔲</span>
                            <span class="palette-label">Glass</span>
                        </button>
                    </div>
                </div>
                <div class="palette-section">
                    <div class="palette-title">Pillars</div>
                    <div class="palette-grid">
                        <button class="palette-btn" id="tool-wood_tower" onclick="Editor.setTool('wood_tower')" title="Wood Pillar">
                            <span class="palette-icon">🏛️</span>
                            <span class="palette-label">Wood</span>
                        </button>
                        <button class="palette-btn" id="tool-stone_tower" onclick="Editor.setTool('stone_tower')" title="Stone Pillar">
                            <span class="palette-icon">🗿</span>
                            <span class="palette-label">Stone</span>
                        </button>
                        <button class="palette-btn" id="tool-ice_tower" onclick="Editor.setTool('ice_tower')" title="Ice Pillar">
                            <span class="palette-icon">🧊</span>
                            <span class="palette-label">Ice</span>
                        </button>
                        <button class="palette-btn" id="tool-glass_tower" onclick="Editor.setTool('glass_tower')" title="Glass Pillar">
                            <span class="palette-icon">🔳</span>
                            <span class="palette-label">Glass</span>
                        </button>
                    </div>
                </div>
                <div class="palette-section">
                    <div class="palette-title">Objects</div>
                    <div class="palette-grid">
                        <button class="palette-btn" id="tool-cookie" onclick="Editor.setTool('cookie')" title="Cookie (Goal)">
                            <span class="palette-icon">🍪</span>
                            <span class="palette-label">Cookie</span>
                        </button>
                    </div>
                </div>
                <div class="palette-section">
                    <div class="palette-title">Tools</div>
                    <div class="palette-grid">
                        <button class="palette-btn" id="tool-delete" onclick="Editor.setTool('delete')" title="Delete">
                            <span class="palette-icon">🗑️</span>
                            <span class="palette-label">Delete</span>
                        </button>
                        <button class="palette-btn" id="tool-move" onclick="Editor.setTool('move')" title="Move">
                            <span class="palette-icon">✋</span>
                            <span class="palette-label">Move</span>
                        </button>
                    </div>
                </div>
                <div class="palette-section">
                    <div class="palette-title">Options</div>
                    <label class="palette-toggle">
                        <input type="checkbox" id="snap-toggle" onchange="Editor.toggleSnap()" checked>
                        <span>Snap to Grid</span>
                    </label>
                    <label class="palette-toggle">
                        <input type="checkbox" id="grid-toggle" onchange="Editor.toggleGrid()" checked>
                        <span>Show Grid</span>
                    </label>
                </div>
            </div>
            
            <div class="level-panel" id="level-panel">
                <div class="panel-header">
                    <h3>📂 Saved Levels</h3>
                    <button class="panel-close" onclick="Editor.toggleList()">×</button>
                </div>
                <div id="level-list"></div>
            </div>
            
            <div class="editor-status">
                <span id="editor-tool-display">Tool: Wood Block</span>
                <span id="editor-item-count">Items: 0</span>
                <span id="editor-coords">X: 0, Y: 0</span>
            </div>
        </div>
        
        <div id="settings-modal" class="modal">
            <div class="modal-content">
                <div class="modal-header">
                    <h2>⚙️ Settings</h2>
                    <button class="modal-close" onclick="Game.closeSettings()">×</button>
                </div>
                <div class="modal-body">
                    <div class="setting-group">
                        <label class="setting-label">🖥️ Resolution Scale</label>
                        <div class="setting-control">
                            <input type="range" id="resolution-slider" min="50" max="150" value="100" 
                                   oninput="Game.updateResolution(this.value)">
                            <span id="resolution-value">100%</span>
                        </div>
                    </div>
                    <div class="setting-group">
                        <label class="setting-label">🔊 Sound</label>
                        <div class="setting-control">
                            <button id="sound-toggle" class="toggle-btn active" onclick="Game.toggleSoundSetting()">ON</button>
                        </div>
                    </div>
                    <div class="setting-group">
                        <label class="setting-label">📐 Grid Size</label>
                        <div class="setting-control">
                            <select id="grid-size-select" onchange="Game.updateGridSize(this.value)">
                                <option value="20">Small (20px)</option>
                                <option value="40" selected>Medium (40px)</option>
                                <option value="60">Large (60px)</option>
                            </select>
                        </div>
                    </div>
                    <div class="setting-group">
                        <label class="setting-label">🎯 Show Trajectory</label>
                        <div class="setting-control">
                            <button id="trajectory-toggle" class="toggle-btn active" onclick="Game.toggleTrajectory()">ON</button>
                        </div>
                    </div>
                    <div class="setting-group">
                        <label class="setting-label">🔊 Volume</label>
                        <div class="volume-group">
                            <div class="volume-row">
                                <span class="volume-label">Master</span>
                                <div class="volume-control">
                                    <input type="range" class="volume-slider" id="master-volume" min="0" max="100" value="80" oninput="Game.updateVolume('master', this.value)">
                                    <span class="volume-value" id="master-volume-val">80%</span>
                                </div>
                            </div>
                            <div class="volume-row">
                                <span class="volume-label">Music</span>
                                <div class="volume-control">
                                    <input type="range" class="volume-slider" id="music-volume" min="0" max="100" value="70" oninput="Game.updateVolume('music', this.value)">
                                    <span class="volume-value" id="music-volume-val">70%</span>
                                </div>
                            </div>
                            <div class="volume-row">
                                <span class="volume-label">SFX</span>
                                <div class="volume-control">
                                    <input type="range" class="volume-slider" id="sfx-volume" min="0" max="100" value="80" oninput="Game.updateVolume('sfx', this.value)">
                                    <span class="volume-value" id="sfx-volume-val">80%</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="modal-btn" onclick="Game.resetSettings()">Reset to Default</button>
                    <button class="modal-btn primary" onclick="Game.saveAndCloseSettings()">Save & Close</button>
                </div>
            </div>
        </div>
        
        <div id="pause-overlay" class="pause-overlay">
            <div class="pause-menu">
                <h2>⏸️ PAUSED</h2>
                <div class="pause-buttons">
                    <button class="pause-btn-item resume" onclick="Game.resumeGame()">▶️ Resume</button>
                    <button class="pause-btn-item" onclick="Game.openSettings()">⚙️ Settings</button>
                    <button class="pause-btn-item quit" onclick="Game.quitToMenu()">🏠 Return to Menu</button>
                </div>
            </div>
        </div>
        
        <div id="victory-overlay" class="game-end-overlay">
            <div class="victory-video-container" id="victory-video-container">
                <video id="rickroll-video" src="assets/Rickroll.mp4" preload="auto"></video>
                <div class="rickroll-text">😭💔 You got rickrolled in the Big 2026 💔😭</div>
                <button class="skip-btn" id="skip-btn" onclick="Game.skipRickroll()">Skip ⏭️</button>
            </div>
            <div class="end-screen" id="win-screen" style="display:none;">
                <h1 class="victory">🎉 VICTORY! 🎉</h1>
                <div class="score-display">⭐ Score: <span id="final-score">0</span></div>
                <div class="end-buttons">
                    <button class="end-btn primary" onclick="Game.restart()">🔄 Play Again</button>
                    <button class="end-btn" onclick="Game.quitToMenu()">🏠 Menu</button>
                </div>
            </div>
        </div>
        
        <div id="defeat-overlay" class="game-end-overlay">
            <div class="end-screen">
                <h1 class="defeat">💔 YOU LOSE!! 💔</h1>
                <div class="score-display">⭐ Score: <span id="final-score-lose">0</span></div>
                <div class="end-buttons">
                    <button class="end-btn primary" onclick="Game.restart()">🔄 Try Again</button>
                    <button class="end-btn" onclick="Game.quitToMenu()">🏠 Menu</button>
                </div>
            </div>
        </div>
        
        // import input
        <input type="file" id="json-import" accept=".json" style="display:none" onchange="Editor.handleImport(event)">
    `;
};

// game logic
const Game = {
    start(levelData = null, isEditorTest = false) {
        game.reset();
        game.screen = 'game';
        game.isEditorTest = isEditorTest;
        this.switchScreen('game');
        this.initPhysics(levelData);
        AudioManager.playMusic('game');
    },

    menu() {
        game.screen = 'menu';
        this.switchScreen('menu');
        if (runner) Runner.stop(runner);
        if (render) Render.stop(render);
        AudioManager.playMusic('menu');
    },

    editor() {
        game.screen = 'editor';
        this.switchScreen('editor');
        Editor.init();
        AudioManager.playMusic('editor');
    },

    switchScreen(id) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(`${id}-screen`).classList.add('active');
    },

    togglePause() {
        if (game.screen !== 'game') return;
        if (game.paused) {
            this.resumeGame();
        } else {
            this.pauseGame();
        }
    },

    pauseGame() {
        if (game.screen !== 'game' || game.paused) return;
        game.paused = true;
        if (runner) runner.enabled = false;
        document.getElementById('pause-overlay').classList.add('active');
    },

    resumeGame() {
        game.paused = false;
        if (runner) runner.enabled = true;
        document.getElementById('pause-overlay').classList.remove('active');
        document.getElementById('settings-modal').classList.remove('active');
    },

    quitToMenu() {
        // Close all overlays
        document.getElementById('pause-overlay').classList.remove('active');
        document.getElementById('victory-overlay').classList.remove('active');
        document.getElementById('defeat-overlay').classList.remove('active');
        document.getElementById('settings-modal').classList.remove('active');

        // Stop the rickroll video if playing
        const video = document.getElementById('rickroll-video');
        if (video) {
            video.pause();
            video.currentTime = 0;
        }

        game.paused = false;
        this.menu();
    },

    restart() {
        // Close all overlays
        document.getElementById('victory-overlay').classList.remove('active');
        document.getElementById('defeat-overlay').classList.remove('active');

        // Stop the rickroll video if playing
        const video = document.getElementById('rickroll-video');
        if (video) {
            video.pause();
            video.currentTime = 0;
        }

        // Reset video container visibility
        const videoContainer = document.getElementById('victory-video-container');
        const winScreen = document.getElementById('win-screen');
        if (videoContainer) videoContainer.style.display = 'block';
        if (winScreen) winScreen.style.display = 'none';

        this.start();
    },

    // win/lose
    showVictory() {
        if (runner) runner.enabled = false;
        AudioManager.stopMusic();

        const overlay = document.getElementById('victory-overlay');
        const videoContainer = document.getElementById('victory-video-container');
        const winScreen = document.getElementById('win-screen');
        const video = document.getElementById('rickroll-video');
        const skipBtn = document.getElementById('skip-btn');

        // For editor tests, skip Rickroll and show win screen directly
        if (game.isEditorTest) {
            videoContainer.style.display = 'none';
            winScreen.style.display = 'block';
            document.getElementById('final-score').textContent = game.score.toLocaleString();
            overlay.classList.add('active');
            return;
        }

        // Reset states
        videoContainer.style.display = 'block';
        winScreen.style.display = 'none';
        overlay.classList.remove('fade-out');

        // Check if user has watched before
        const hasWatched = localStorage.getItem('fs_rickroll_watched') === 'true';
        if (hasWatched) {
            skipBtn.classList.add('visible');
        } else {
            skipBtn.classList.remove('visible');
        }

        // Show overlay and play video
        overlay.classList.add('active');
        video.currentTime = 0;
        video.play().catch(() => { });

        // video done
        video.onended = () => {
            this.onRickrollComplete();
        };
    },

    onRickrollComplete() {
        // Mark as watched
        localStorage.setItem('fs_rickroll_watched', 'true');

        const videoContainer = document.getElementById('victory-video-container');
        const winScreen = document.getElementById('win-screen');

        // Fade out video
        videoContainer.style.transition = 'opacity 0.5s ease';
        videoContainer.style.opacity = '0';

        setTimeout(() => {
            videoContainer.style.display = 'none';
            videoContainer.style.opacity = '1';

            // Show win screen
            document.getElementById('final-score').textContent = game.score.toLocaleString();
            winScreen.style.display = 'block';
        }, 500);
    },

    skipRickroll() {
        const video = document.getElementById('rickroll-video');
        if (video) {
            video.pause();
        }
        this.onRickrollComplete();
    },

    showDefeat() {
        if (runner) runner.enabled = false;
        AudioManager.stopMusic();

        document.getElementById('final-score-lose').textContent = game.score.toLocaleString();
        document.getElementById('defeat-overlay').classList.add('active');
    },

    checkGameOver() {
        // Check if player has no more raccoons and cookies remain
        if (game.queue.length === 0 && game.state === 'landed' && game.cookies.length > 0) {
            // This was the last raccoon and there are still cookies
            setTimeout(() => {
                this.showDefeat();
            }, 1000);
            return true;
        }
        return false;
    },

    toggleSound() {
        Settings.sound = !Settings.sound;
        Settings.save();
        AudioManager.applyVolumes();

        // Update button in side panel if visible
        const soundIcons = document.querySelectorAll('.side-panel .wood-icon-btn');
        soundIcons.forEach(btn => {
            if (btn.textContent.includes('🔊') || btn.textContent.includes('🔇')) {
                btn.textContent = Settings.sound ? '🔊' : '🔇';
            }
        });
    },

    showInfo() {
        alert('🦝 FlavorShot v1.0\n\nA physics puzzle game by adicooding-js\n\nLaunch raccoons at cookies using the slingshot.\nDifferent raccoons have different abilities!\n\n🪵 Wood blocks are standard\n🪨 Stone blocks are heavy\n🧊 Ice blocks are slippery\n🔲 Glass blocks are fragile\n\nUse pillars (🏛️) to build towers!');
    },

    // settings
    openSettings() {
        document.getElementById('settings-modal').classList.add('active');
        this.syncSettingsUI();
    },

    closeSettings() {
        document.getElementById('settings-modal').classList.remove('active');
    },

    syncSettingsUI() {
        document.getElementById('resolution-slider').value = Settings.resolution;
        document.getElementById('resolution-value').textContent = Settings.resolution + '%';

        const soundBtn = document.getElementById('sound-toggle');
        soundBtn.textContent = Settings.sound ? 'ON' : 'OFF';
        soundBtn.classList.toggle('active', Settings.sound);

        document.getElementById('grid-size-select').value = Settings.gridSize;

        const trajBtn = document.getElementById('trajectory-toggle');
        trajBtn.textContent = Settings.showTrajectory ? 'ON' : 'OFF';
        trajBtn.classList.toggle('active', Settings.showTrajectory);

        // audio sliders
        document.getElementById('master-volume').value = Settings.masterVolume;
        document.getElementById('master-volume-val').textContent = Settings.masterVolume + '%';
        document.getElementById('music-volume').value = Settings.musicVolume;
        document.getElementById('music-volume-val').textContent = Settings.musicVolume + '%';
        document.getElementById('sfx-volume').value = Settings.sfxVolume;
        document.getElementById('sfx-volume-val').textContent = Settings.sfxVolume + '%';
    },

    updateVolume(type, value) {
        const val = parseInt(value);
        if (type === 'master') {
            Settings.masterVolume = val;
            document.getElementById('master-volume-val').textContent = val + '%';
        } else if (type === 'music') {
            Settings.musicVolume = val;
            document.getElementById('music-volume-val').textContent = val + '%';
        } else if (type === 'sfx') {
            Settings.sfxVolume = val;
            document.getElementById('sfx-volume-val').textContent = val + '%';
        }
        AudioManager.applyVolumes();
    },

    updateResolution(value) {
        Settings.resolution = parseInt(value);
        document.getElementById('resolution-value').textContent = value + '%';
        document.body.style.transform = `scale(${value / 100})`;
        document.body.style.transformOrigin = 'top left';
        document.body.style.width = `${10000 / value}%`;
        document.body.style.height = `${10000 / value}%`;
    },

    toggleSoundSetting() {
        Settings.sound = !Settings.sound;
        const btn = document.getElementById('sound-toggle');
        btn.textContent = Settings.sound ? 'ON' : 'OFF';
        btn.classList.toggle('active', Settings.sound);
        AudioManager.applyVolumes();
    },

    updateGridSize(value) {
        Settings.gridSize = parseInt(value);
    },

    toggleTrajectory() {
        Settings.showTrajectory = !Settings.showTrajectory;
        const btn = document.getElementById('trajectory-toggle');
        btn.textContent = Settings.showTrajectory ? 'ON' : 'OFF';
        btn.classList.toggle('active', Settings.showTrajectory);
    },

    resetSettings() {
        Settings.resolution = 100;
        Settings.sound = true;
        Settings.gridSize = 40;
        Settings.snapToGrid = true;
        Settings.showTrajectory = true;
        Settings.masterVolume = 80;
        Settings.musicVolume = 70;
        Settings.sfxVolume = 80;
        this.syncSettingsUI();
        this.updateResolution(100);
        AudioManager.applyVolumes();
    },

    saveAndCloseSettings() {
        Settings.save();
        this.closeSettings();
    },

    initPhysics(levelData) {
        const container = document.getElementById('game-canvas');
        container.innerHTML = '';

        engine = Engine.create();
        world = engine.world;
        world.gravity.y = CONFIG.PHYSICS.gravity;

        const W = container.clientWidth || window.innerWidth;
        const H = container.clientHeight || window.innerHeight;
        const groundY = H - 50;
        CONFIG.SLING.y = groundY - 100;

        render = Render.create({
            element: container,
            engine,
            options: {
                width: W, height: H,
                wireframes: false,
                background: 'transparent'
            }
        });

        // the ground
        const ground = Bodies.rectangle(W / 2, H - 25, W + 500, 50, {
            isStatic: true,
            friction: 1,
            render: { fillStyle: CONFIG.COLORS.ground }
        });

        game.blocks = [];
        game.cookies = [];

        // make level
        if (levelData && levelData.length) {
            this.loadLevel(levelData, groundY, W);
        } else {
            this.buildDefaultLevel(groundY, W);
        }

        // make player
        this.createRacoon();

        World.add(world, [ground, racoon, band, ...game.blocks, ...game.cookies]);

        // mouse control
        const mouse = Mouse.create(render.canvas);
        mouseConstraint = MouseConstraint.create(engine, {
            mouse,
            constraint: { stiffness: 0.9, render: { visible: false } }
        });
        World.add(world, mouseConstraint);
        render.mouse = mouse;

        this.setupEvents();
        this.updateHUD();

        Render.run(render);
        runner = Runner.create();
        Runner.run(runner, engine);
    },

    buildDefaultLevel(groundY, W) {
        const fX = W - 300;

        // big fortress
        const structure = [
            // bottom
            { x: fX - 60, y: groundY - 30, w: 20, h: 60 },
            { x: fX + 60, y: groundY - 30, w: 20, h: 60 },
            { x: fX, y: groundY - 65, w: 160, h: 15 },
            // middle
            { x: fX - 35, y: groundY - 100, w: 20, h: 55 },
            { x: fX + 35, y: groundY - 100, w: 20, h: 55 },
            { x: fX, y: groundY - 135, w: 110, h: 15 },
            // top
            { x: fX, y: groundY - 170, w: 20, h: 55 },
            { x: fX, y: groundY - 205, w: 60, h: 15 }
        ];

        structure.forEach(s => {
            const block = Bodies.rectangle(s.x, s.y, s.w, s.h, {
                label: 'block',
                friction: 0.8,
                frictionStatic: 2,
                restitution: 0.1,
                density: 0.003,
                render: {
                    fillStyle: CONFIG.COLORS.block.fill,
                    strokeStyle: CONFIG.COLORS.block.stroke,
                    lineWidth: 2
                }
            });
            game.blocks.push(block);
        });

        // cookies
        [
            { x: fX, y: groundY - 40 },
            { x: fX, y: groundY - 105 },
            { x: fX, y: groundY - 175 }
        ].forEach(c => {
            const cookie = Bodies.circle(c.x, c.y, 18, {
                label: 'cookie',
                friction: 0.5,
                restitution: 0.3,
                density: 0.002,
                render: {
                    sprite: { texture: ASSETS.cookie, xScale: 1.3, yScale: 1.3 }
                }
            });
            game.cookies.push(cookie);
        });
    },

    loadLevel(data, groundY, W) {
        data.forEach(item => {
            if (item.type === 'cookie') {
                const cookie = Bodies.circle(item.x, item.y, 18, {
                    label: 'cookie',
                    friction: 0.5,
                    restitution: 0.3,
                    density: 0.002,
                    render: { sprite: { texture: ASSETS.cookie, xScale: 1.3, yScale: 1.3 } }
                });
                game.cookies.push(cookie);
            } else if (BLOCK_TYPES[item.type]) {
                // proper block type from editor
                const blockType = BLOCK_TYPES[item.type];
                const block = Bodies.rectangle(item.x, item.y, blockType.width, blockType.height, {
                    label: 'block',
                    friction: blockType.friction,
                    frictionStatic: 2,
                    restitution: blockType.restitution,
                    density: blockType.density,
                    render: {
                        fillStyle: blockType.fill,
                        strokeStyle: blockType.stroke,
                        lineWidth: 2
                    }
                });
                game.blocks.push(block);
            } else {
                // legacy block format
                const block = Bodies.rectangle(item.x, item.y, 60, 25, {
                    label: 'block',
                    friction: 0.8,
                    frictionStatic: 2,
                    restitution: 0.2,
                    density: 0.003,
                    render: { fillStyle: CONFIG.COLORS.block.fill, strokeStyle: CONFIG.COLORS.block.stroke, lineWidth: 2 }
                });
                game.blocks.push(block);
            }
        });
    },

    createRacoon() {
        const type = RACOONS[game.current];

        racoon = Bodies.circle(CONFIG.SLING.x, CONFIG.SLING.y, CONFIG.SLING.radius, {
            label: 'racoon',
            restitution: 0.5,
            friction: 0.5,
            frictionAir: 0.02,
            density: game.current === 2 ? 0.008 : 0.004,
            collisionFilter: { group: -1, category: 0x0002, mask: 0x0001 },
            render: {
                sprite: {
                    texture: ASSETS.racoons[game.current],
                    xScale: type.scale,
                    yScale: type.scale
                }
            }
        });

        band = Constraint.create({
            pointA: { x: CONFIG.SLING.x, y: CONFIG.SLING.y },
            bodyB: racoon,
            stiffness: 0.02,
            damping: 0.01,
            length: 0,
            render: { visible: false }
        });

        game.state = 'idle';
        game.dragging = false;
        game.abilityUsed = false;
    },

    setupEvents() {
        // drag start
        Events.on(mouseConstraint, 'startdrag', e => {
            if (e.body === racoon && game.state === 'idle') {
                const dist = Math.hypot(e.body.position.x - CONFIG.SLING.x, e.body.position.y - CONFIG.SLING.y);
                if (dist < 60) {
                    game.state = 'aiming';
                    game.dragging = true;
                } else {
                    mouseConstraint.body = null;
                }
            } else {
                mouseConstraint.body = null;
            }
        });

        // launch
        Events.on(mouseConstraint, 'enddrag', e => {
            if (e.body === racoon && game.state === 'aiming') {
                game.dragging = false;
                const dx = CONFIG.SLING.x - racoon.position.x;
                const dy = CONFIG.SLING.y - racoon.position.y;
                const dist = Math.hypot(dx, dy);

                if (dist >= CONFIG.SLING.minPull) {
                    game.state = 'firing';
                    setTimeout(() => {
                        band.bodyB = null;
                        const power = Math.min(dist / CONFIG.SLING.maxStretch, 1);
                        Body.setVelocity(racoon, {
                            x: dx * CONFIG.SLING.power * power,
                            y: dy * CONFIG.SLING.power * power
                        });
                        racoon.collisionFilter = { group: 0, category: 0x0001, mask: 0x0001 };
                        game.state = 'flying';
                        this.setInstruction('Tap for ability! (Scout only)');
                    }, 30);
                } else {
                    game.state = 'idle';
                }
            }
        });

        // scout tap
        render.canvas.addEventListener('click', () => {
            if (game.state === 'flying' && !game.abilityUsed && RACOONS[game.current].ability === 'SPEED') {
                game.abilityUsed = true;
                Body.setVelocity(racoon, {
                    x: racoon.velocity.x * 1.9,
                    y: racoon.velocity.y * 0.6
                });
                this.showMessage('⚡ DASH!', '#2196F3');
                this.createParticles(racoon.position.x, racoon.position.y, '#2196F3', 8);
            }
        });

        // physics loop
        Events.on(engine, 'beforeUpdate', () => {
            // limit slingshot
            if (game.state === 'aiming' && game.dragging) {
                const { x, y } = racoon.position;
                const dx = x - CONFIG.SLING.x;
                const dy = y - CONFIG.SLING.y;
                const dist = Math.hypot(dx, dy);

                if (dist > CONFIG.SLING.maxStretch) {
                    const angle = Math.atan2(dy, dx);
                    Body.setPosition(racoon, {
                        x: CONFIG.SLING.x + Math.cos(angle) * CONFIG.SLING.maxStretch,
                        y: CONFIG.SLING.y + Math.sin(angle) * CONFIG.SLING.maxStretch
                    });
                    Body.setVelocity(racoon, { x: 0, y: 0 });
                }

                // no shooting backwards
                if (x > CONFIG.SLING.x + 20) {
                    Body.setPosition(racoon, { x: CONFIG.SLING.x + 20, y });
                }
            }

            // landed?
            if (game.state === 'flying') {
                const speed = Math.hypot(racoon.velocity.x, racoon.velocity.y);
                if (speed < 0.3) {
                    game.state = 'landed';
                    this.setInstruction('Press SPACE for next raccoon');
                }
            }
        });

        // collisions
        Events.on(engine, 'collisionStart', ({ pairs }) => {
            pairs.forEach(({ bodyA, bodyB }) => {
                // chef go boom
                if (!game.abilityUsed && RACOONS[game.current].ability === 'EXPLODE') {
                    const hitBlock = bodyA.label === 'block' || bodyB.label === 'block';
                    const hasRacoon = bodyA.label === 'racoon' || bodyB.label === 'racoon';
                    if (hitBlock && hasRacoon) {
                        this.triggerExplosion();
                    }
                }

                // get cookie
                const cookie = bodyA.label === 'cookie' ? bodyA : bodyB.label === 'cookie' ? bodyB : null;
                if (cookie) {
                    const hitter = cookie === bodyA ? bodyB : bodyA;
                    const speed = Math.hypot(hitter.velocity.x, hitter.velocity.y);
                    if (speed > 2) {
                        this.collectCookie(cookie);
                    }
                }
            });
        });

        // draw extra stuff
        Events.on(render, 'afterRender', () => this.customRender());

        // keys
        document.onkeydown = e => {
            if (e.code === 'Space' && game.screen === 'game') {
                e.preventDefault();
                this.nextRacoon();
            }
            if (e.code === 'KeyR' && game.screen === 'game') {
                location.reload();
            }
            if (e.code === 'Escape') {
                if (game.screen === 'game') {
                    this.togglePause();
                } else {
                    this.menu();
                }
            }
        };
    },

    customRender() {
        const ctx = render.context;
        const { x: bx, y: by } = racoon.position;

        // sling img
        if (images.slingshot.complete) {
            ctx.drawImage(images.slingshot, CONFIG.SLING.x - 40, CONFIG.SLING.y - 60, 80, 150);
        }

        // bands
        if (game.state === 'idle' || game.state === 'aiming') {
            ctx.strokeStyle = '#5D4037';
            ctx.lineWidth = 8;
            ctx.lineCap = 'round';

            // left
            ctx.beginPath();
            ctx.moveTo(CONFIG.SLING.x - 22, CONFIG.SLING.y - 25);
            ctx.lineTo(bx - 8, by);
            ctx.stroke();

            // right
            ctx.beginPath();
            ctx.moveTo(CONFIG.SLING.x + 22, CONFIG.SLING.y - 25);
            ctx.lineTo(bx + 8, by);
            ctx.stroke();
        }

        // aim line
        if (game.state === 'aiming' && game.dragging) {
            const dx = CONFIG.SLING.x - bx;
            const dy = CONFIG.SLING.y - by;
            const dist = Math.hypot(dx, dy);

            if (dist >= CONFIG.SLING.minPull) {
                const power = Math.min(dist / CONFIG.SLING.maxStretch, 1);
                let vx = dx * CONFIG.SLING.power * power;
                let vy = dy * CONFIG.SLING.power * power;
                let px = bx, py = by;

                for (let i = 0; i < 50; i++) {
                    px += vx;
                    py += vy;
                    vy += 0.001;

                    ctx.beginPath();
                    ctx.arc(px, py, Math.max(1, 5 - i * 0.1), 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(255, 255, 255, ${0.8 - i * 0.015})`;
                    ctx.fill();
                }
            }
        }

        // power circle
        if (game.state === 'aiming') {
            const dist = Math.hypot(bx - CONFIG.SLING.x, by - CONFIG.SLING.y);
            const power = Math.min(dist / CONFIG.SLING.maxStretch, 1);

            if (power > 0.7) {
                ctx.beginPath();
                ctx.arc(bx, by, CONFIG.SLING.radius + 8, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(255, ${Math.floor(255 * (1 - power))}, 0, ${power})`;
                ctx.lineWidth = 3;
                ctx.stroke();
            }
        }
    },

    triggerExplosion() {
        if (game.abilityUsed) return;
        game.abilityUsed = true;

        const pos = racoon.position;
        this.showMessage('💥 BOOM!', '#FF5722');
        this.createParticles(pos.x, pos.y, '#FF5722', 16);

        // yeet physics
        Composite.allBodies(world).forEach(body => {
            if (body.isStatic || body === racoon) return;
            const dx = body.position.x - pos.x;
            const dy = body.position.y - pos.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 200 && dist > 0) {
                const force = 0.08 * (1 - dist / 200);
                Body.applyForce(body, body.position, {
                    x: (dx / dist) * force,
                    y: (dy / dist) * force - 0.03
                });
            }
        });
    },

    createParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count;
            const particle = Bodies.circle(
                x + Math.cos(angle) * 20,
                y + Math.sin(angle) * 20,
                6,
                {
                    label: 'particle',
                    friction: 0,
                    restitution: 0.8,
                    density: 0.0005,
                    render: { fillStyle: color }
                }
            );
            Body.setVelocity(particle, {
                x: Math.cos(angle) * 10,
                y: Math.sin(angle) * 10 - 5
            });
            World.add(world, particle);
            setTimeout(() => World.remove(world, particle), 800);
        }
    },

    collectCookie(cookie) {
        if (!game.cookies.includes(cookie)) return;

        World.remove(world, cookie);
        game.cookies.splice(game.cookies.indexOf(cookie), 1);
        game.score += 1000;

        this.createParticles(cookie.position.x, cookie.position.y, '#FFD700', 8);
        this.showMessage('+1000', '#FFD700');
        this.updateHUD();

        if (game.cookies.length === 0) {
            setTimeout(() => {
                this.showVictory();
            }, 500);
        }
    },

    nextRacoon() {
        if (game.state !== 'landed' && game.state !== 'flying') return;

        // last guy check
        if (game.queue.length === 0 && game.cookies.length > 0) {
            // u loose
            setTimeout(() => {
                this.showDefeat();
            }, 500);
            return;
        }

        World.remove(world, racoon);
        World.remove(world, band);

        if (game.queue.length > 0) {
            game.current = game.queue.shift();
        }

        this.createRacoon();
        World.add(world, [racoon, band]);
        this.updateHUD();
        this.setInstruction('Pull back and release to launch!');
    },

    updateHUD() {
        document.getElementById('score-display').textContent = game.score.toLocaleString();
        document.getElementById('cookie-display').textContent = game.cookies.length;

        // queue
        const queue = document.getElementById('racoon-queue');
        queue.innerHTML = '';
        [game.current, ...game.queue].forEach((idx, i) => {
            const div = document.createElement('div');
            div.className = `queue-item ${i === 0 ? 'active' : ''}`;
            div.innerHTML = `<img src="${ASSETS.racoons[idx]}" alt="Racoon">`;
            queue.appendChild(div);
        });

        // badge
        const type = RACOONS[game.current];
        const badge = document.getElementById('ability-badge');
        badge.className = `ability-badge ${type.ability.toLowerCase()}`;
        badge.innerHTML = `<span>${type.desc}</span>`;
    },

    setInstruction(text) {
        document.getElementById('instruction-box').textContent = text;
    },

    showMessage(text, color) {
        const msg = document.createElement('div');
        msg.className = 'game-message';
        msg.textContent = text;
        msg.style.color = color;
        document.body.appendChild(msg);
        setTimeout(() => msg.remove(), 2000);
    }
};
// level editor

const Editor = {
    engine: null,
    render: null,
    runner: null,
    items: [],
    history: [],
    tool: 'wood',
    showGrid: true,
    snapEnabled: true,
    W: 0,
    H: 0,
    movingItem: null,

    init() {
        const container = document.getElementById('editor-canvas');
        container.innerHTML = '';
        this.items = [];
        this.history = [];
        this.tool = 'wood';

        this.engine = Engine.create();
        this.engine.world.gravity.y = 0;

        this.W = container.clientWidth || window.innerWidth;
        this.H = container.clientHeight || window.innerHeight;

        this.render = Render.create({
            element: container,
            engine: this.engine,
            options: {
                width: this.W,
                height: this.H,
                wireframes: false,
                background: '#1e3a5f'
            }
        });

        // ground
        World.add(this.engine.world, Bodies.rectangle(this.W / 2, this.H - 25, this.W, 50, {
            isStatic: true,
            label: 'ground',
            render: { fillStyle: CONFIG.COLORS.ground }
        }));

        // sling marker
        World.add(this.engine.world, Bodies.circle(180, this.H - 130, 35, {
            isStatic: true,
            label: 'sling-marker',
            render: { fillStyle: 'rgba(255, 107, 53, 0.3)' }
        }));

        // events
        this.setupEvents(container);

        // grid
        Events.on(this.render, 'afterRender', () => this.drawGrid());

        Render.run(this.render);
        this.runner = Runner.create();
        Runner.run(this.runner, this.engine);

        this.updateList();
        this.updateStatus();
    },

    setupEvents(container) {
        // mouse coords
        container.onmousemove = (e) => {
            const rect = container.getBoundingClientRect();
            const x = Math.round(e.clientX - rect.left);
            const y = Math.round(e.clientY - rect.top);
            const coords = document.getElementById('editor-coords');
            if (coords) coords.textContent = `X: ${x}, Y: ${y}`;
        };

        // click
        container.onclick = (e) => {
            const rect = container.getBoundingClientRect();
            let x = e.clientX - rect.left;
            let y = e.clientY - rect.top;

            // snap
            if (this.snapEnabled) {
                const grid = Settings.gridSize;
                x = Math.round(x / grid) * grid;
                y = Math.round(y / grid) * grid;
            }

            // bounds
            if (y > this.H - 60 || x < 160) return;

            // tools logic
            if (this.tool === 'delete') {
                const target = this.items.find(b => Math.hypot(b.position.x - x, b.position.y - y) < 35);
                if (target) {
                    this.saveHistory();
                    World.remove(this.engine.world, target);
                    this.items = this.items.filter(b => b !== target);
                    this.updateStatus();
                }
            } else if (this.tool === 'move') {
                // move is managed elsewhere
            } else if (this.tool === 'cookie') {
                this.saveHistory();
                const cookie = Bodies.circle(x, y, 18, {
                    isStatic: true,
                    label: 'cookie',
                    render: { sprite: { texture: ASSETS.cookie, xScale: 1.3, yScale: 1.3 } }
                });
                this.items.push(cookie);
                World.add(this.engine.world, cookie);
                this.updateStatus();
            } else if (BLOCK_TYPES[this.tool]) {
                this.saveHistory();
                const type = BLOCK_TYPES[this.tool];
                const block = Bodies.rectangle(x, y, type.width, type.height, {
                    isStatic: true,
                    label: this.tool,
                    render: {
                        fillStyle: type.fill,
                        strokeStyle: type.stroke,
                        lineWidth: 2
                    }
                });
                this.items.push(block);
                World.add(this.engine.world, block);
                this.updateStatus();
            }
        };
    },

    drawGrid() {
        if (!this.showGrid) return;
        const ctx = this.render.context;
        const grid = Settings.gridSize;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;

        for (let x = 0; x < this.W; x += grid) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.H);
            ctx.stroke();
        }
        for (let y = 0; y < this.H; y += grid) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(this.W, y);
            ctx.stroke();
        }

        // draw build zone
        ctx.fillStyle = 'rgba(255, 107, 53, 0.1)';
        ctx.fillRect(0, 0, 160, this.H);
        ctx.fillRect(0, this.H - 60, this.W, 60);
    },

    setTool(t) {
        this.tool = t;
        document.querySelectorAll('.palette-btn').forEach(b => b.classList.remove('active'));
        const btn = document.getElementById(`tool-${t}`);
        if (btn) btn.classList.add('active');

        // update text
        let toolName = t.charAt(0).toUpperCase() + t.slice(1);
        if (BLOCK_TYPES[t]) toolName = BLOCK_TYPES[t].name + ' Block';
        if (t === 'cookie') toolName = 'Cookie';
        if (t === 'delete') toolName = 'Delete';
        if (t === 'move') toolName = 'Move';

        const display = document.getElementById('editor-tool-display');
        if (display) display.textContent = `Tool: ${toolName}`;
    },

    saveHistory() {
        const state = this.items.map(b => ({
            type: b.label,
            x: b.position.x,
            y: b.position.y
        }));
        this.history.push(state);
        if (this.history.length > 20) this.history.shift();
    },

    undo() {
        if (this.history.length === 0) return;

        // Clear current
        this.items.forEach(b => World.remove(this.engine.world, b));
        this.items = [];

        // restore
        const state = this.history.pop();
        state.forEach(item => this.createItem(item));
        this.updateStatus();
    },

    clear() {
        if (this.items.length === 0) return;
        if (!confirm('Clear all items?')) return;

        this.saveHistory();
        this.items.forEach(b => World.remove(this.engine.world, b));
        this.items = [];
        this.updateStatus();
    },

    createItem(item) {
        let body;
        if (item.type === 'cookie') {
            body = Bodies.circle(item.x, item.y, 18, {
                isStatic: true,
                label: 'cookie',
                render: { sprite: { texture: ASSETS.cookie, xScale: 1.3, yScale: 1.3 } }
            });
        } else if (BLOCK_TYPES[item.type]) {
            const type = BLOCK_TYPES[item.type];
            body = Bodies.rectangle(item.x, item.y, type.width, type.height, {
                isStatic: true,
                label: item.type,
                render: { fillStyle: type.fill, strokeStyle: type.stroke, lineWidth: 2 }
            });
        } else {
            // old blocks
            body = Bodies.rectangle(item.x, item.y, 60, 25, {
                isStatic: true,
                label: 'wood',
                render: { fillStyle: BLOCK_TYPES.wood.fill, strokeStyle: BLOCK_TYPES.wood.stroke, lineWidth: 2 }
            });
        }
        this.items.push(body);
        World.add(this.engine.world, body);
    },

    toggleSnap() {
        this.snapEnabled = document.getElementById('snap-toggle').checked;
    },

    toggleGrid() {
        this.showGrid = document.getElementById('grid-toggle').checked;
    },

    updateStatus() {
        const count = document.getElementById('editor-item-count');
        if (count) count.textContent = `Items: ${this.items.length}`;
    },
    // save load stuff

    save() {
        const name = prompt('Level name:');
        if (!name) return;

        const data = this.items.map(b => ({
            type: b.label,
            x: Math.round(b.position.x),
            y: Math.round(b.position.y)
        }));

        const saves = JSON.parse(localStorage.getItem('fs_levels') || '[]');
        saves.push({
            name,
            data,
            created: new Date().toISOString()
        });
        localStorage.setItem('fs_levels', JSON.stringify(saves));

        alert('✅ Level saved!');
        this.updateList();
    },

    toggleList() {
        const panel = document.getElementById('level-panel');
        panel.classList.toggle('active');
    },

    updateList() {
        const saves = JSON.parse(localStorage.getItem('fs_levels') || '[]');
        const list = document.getElementById('level-list');
        if (!list) return;

        if (saves.length === 0) {
            list.innerHTML = '<p style="color:#999;text-align:center;padding:20px">No saved levels yet</p>';
            return;
        }

        list.innerHTML = saves.map((s, i) => `
            <div class="level-item" onclick="Editor.load(${i})">
                <span class="level-name">${s.name}</span>
                <div class="level-actions">
                    <button class="level-action-btn" onclick="event.stopPropagation(); Editor.exportLevel(${i})" title="Export">📤</button>
                    <button class="level-action-btn delete" onclick="event.stopPropagation(); Editor.delete(${i})" title="Delete">🗑️</button>
                </div>
            </div>
        `).join('');
    },

    load(idx) {
        const saves = JSON.parse(localStorage.getItem('fs_levels') || '[]');
        const level = saves[idx];
        if (!level) return;

        this.items.forEach(b => World.remove(this.engine.world, b));
        this.items = [];
        this.history = [];

        level.data.forEach(item => this.createItem(item));

        document.getElementById('level-panel').classList.remove('active');
        this.updateStatus();
    },

    delete(idx) {
        if (!confirm('Delete this level?')) return;
        const saves = JSON.parse(localStorage.getItem('fs_levels') || '[]');
        saves.splice(idx, 1);
        localStorage.setItem('fs_levels', JSON.stringify(saves));
        this.updateList();
    },

    // json junk

    exportJSON() {
        if (this.items.length === 0) {
            alert('Add some items first!');
            return;
        }

        const name = prompt('Export name:', 'my_level');
        if (!name) return;

        const levelData = {
            name: name,
            version: '1.0',
            created: new Date().toISOString(),
            game: 'FlavorShot',
            items: this.items.map(b => ({
                type: b.label,
                x: Math.round(b.position.x),
                y: Math.round(b.position.y)
            }))
        };

        const json = JSON.stringify(levelData, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `${name}.json`;
        a.click();
        URL.revokeObjectURL(url);
    },

    exportLevel(idx) {
        const saves = JSON.parse(localStorage.getItem('fs_levels') || '[]');
        const level = saves[idx];
        if (!level) return;

        const levelData = {
            name: level.name,
            version: '1.0',
            created: level.created || new Date().toISOString(),
            game: 'FlavorShot',
            items: level.data
        };

        const json = JSON.stringify(levelData, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `${level.name}.json`;
        a.click();
        URL.revokeObjectURL(url);
    },

    importJSON() {
        document.getElementById('json-import').click();
    },

    handleImport(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);

                if (!data.items || !Array.isArray(data.items)) {
                    throw new Error('Invalid level format');
                }

                // clear
                this.items.forEach(b => World.remove(this.engine.world, b));
                this.items = [];
                this.history = [];

                // load
                data.items.forEach(item => this.createItem(item));

                this.updateStatus();
                alert(`✅ Loaded level: ${data.name || 'Untitled'}`);
            } catch (err) {
                alert('❌ Error loading level: ' + err.message);
            }
        };
        reader.readAsText(file);
        event.target.value = '';
    },

    createItem(item) {
        const x = item.x;
        const y = item.y;
        const type = item.type;

        if (type === 'cookie') {
            const cookie = Bodies.circle(x, y, 18, {
                isStatic: true,
                label: 'cookie',
                render: { sprite: { texture: ASSETS.cookie, xScale: 1.3, yScale: 1.3 } }
            });
            this.items.push(cookie);
            World.add(this.engine.world, cookie);
        } else if (BLOCK_TYPES[type]) {
            const blockType = BLOCK_TYPES[type];
            const block = Bodies.rectangle(x, y, blockType.width, blockType.height, {
                isStatic: true,
                label: type,
                render: {
                    fillStyle: blockType.fill,
                    strokeStyle: blockType.stroke,
                    lineWidth: 2
                }
            });
            this.items.push(block);
            World.add(this.engine.world, block);
        }
    },

    test() {
        if (this.items.length === 0) {
            alert('Add some blocks and cookies first!');
            return;
        }

        // cookie check
        const hasCookie = this.items.some(b => b.label === 'cookie');
        if (!hasCookie) {
            alert('Add at least one cookie (goal) to test!');
            return;
        }

        const levelData = this.items.map(b => ({
            type: b.label,
            x: b.position.x,
            y: b.position.y
        }));

        Runner.stop(this.runner);
        Render.stop(this.render);
        Game.start(levelData, true);
    }
};
// init
createUI();
AudioManager.init();
console.log('🦝 FlavorShot by adicooding-js - Ready!');



