let particles = [];
const gameArea = document.getElementById("gameArea");
const gameCanvas = document.getElementById("gameCanvas");
let teamA = [], teamB = [];
let lastTime = 0, timeScale = 1, simTime = 0, isPaused = true;
let currentZoom = 1, translateX = 0, translateY = 0, isDragging = false, startX, startY;
let gameEnded = false;

let isMultiplayer = false;
let socket = null;
let myTeam = null;

let isDrafting = false;
let currentBudget = 2000;
const MAX_BUDGET = 2000;
let draftArmy = [];

let WORLD_WIDTH = 2000;
let WORLD_HEIGHT = 1200;
let baseScale = 1;

const bootScreen = document.getElementById('bootScreen');
const bootBarFill = document.querySelector('.bootBarFill');
const bootPercent = document.querySelector('.bootPercent');
const bootSpriteImg = document.querySelector('.bootSpriteImg');

const bootSpriteFolders = [
    'adulte',
    'batman',
    'batte',
    'boxeur',
    'chien',
    'enfant',
    'gorille',
    'oie'
];

const bootSpriteStates = [
    'attack',
    'hit',
    'idle'
];

function randomizeBootSprite() {

    if (!bootSpriteImg) return;

    const randomFolder =
        bootSpriteFolders[
            Math.floor(
                seededRandom() * bootSpriteFolders.length
            )
            ];

    const randomState =
        bootSpriteStates[
            Math.floor(
                seededRandom() * bootSpriteStates.length
            )
            ];

    bootSpriteImg.src =
        `./sprites/${randomFolder}/${randomState}.svg`;
}

function runBootSequence(realLoadingPromise) {

    return new Promise(async (resolve) => {

        let progress = 0;

        let realLoadingDone = false;

        const minDuration = 1000;

        const startTime = performance.now();

        realLoadingPromise.then(() => {
            realLoadingDone = true;
        });

        const interval = setInterval(() => {

            if (!realLoadingDone) {

                progress += seededRandom() * 12;

                if (progress > 82) {
                    progress = 82;
                }

            } else {

                progress += seededRandom() * 35;

                if (progress > 100) {
                    progress = 100;
                }

            }

            bootBarFill.style.width = `${progress}%`;

            bootPercent.innerText =
                `${Math.floor(progress)}%`;

        }, 60);

        await realLoadingPromise;

        const elapsed =
            performance.now() - startTime;

        if (elapsed < minDuration) {

            await new Promise(r =>
                setTimeout(r, minDuration - elapsed)
            );

        }

        progress = 100;

        bootBarFill.style.width = `100%`;

        bootPercent.innerText = `100%`;

        clearInterval(interval);

        setTimeout(() => {

            resolve();

        }, 250);

    });

}


const SANDBOX_TYPES = [
    'adulte',
    'enfant',
    'boxeur',
    'gorille',
    'batman',
    'chien',
    'batte',
    'oie'
];

const sandboxState = {
    teamA: {},
    teamB: {}
};

SANDBOX_TYPES.forEach(type => {
    sandboxState.teamA[type] = 0;
    sandboxState.teamB[type] = 0;
});

sandboxState.teamA.adulte = 5;
sandboxState.teamB.enfant = 10;

gameCanvas.style.transformOrigin = "0 0";

const ResourceManager = {
    images: {},
    assets: {},
    loaded: 0,
    toLoad: 0,

    prepareAssets() {
        const states = ['idle', 'attack', 'hit'];
        if (typeof CHAR_TYPES !== 'undefined') {
            Object.keys(CHAR_TYPES).forEach(type => {
                states.forEach(state => {
                    this.assets[`${type}_${state}`] = `./sprites/${type}/${state}.svg`;
                });
            });
        }
    },

    init() {
        this.prepareAssets();
        this.toLoad = Object.keys(this.assets).length;
        this.loaded = 0;

        return new Promise((resolve) => {
            if (this.toLoad === 0) resolve();

            for (let key in this.assets) {
                const img = new Image();
                img.src = this.assets[key];
                img.onload = () => {
                    this.images[key] = img;
                    this.loaded++;
                    if (this.loaded === this.toLoad) resolve();
                };
                img.onerror = () => {
                    this.loaded++;
                    if (this.loaded === this.toLoad) resolve();
                };
            }
        });
    }
};

class Particle {
    constructor(x, y, targetCanvasId = "gameCanvas") {
        this.x = x;
        this.y = y;
        this.groundY = y + (seededRandom() * 30 - 10);
        const colors = ['#FF007F', '#4b84fd', '#3cd301', '#CCFF00', '#FF00FF', '#FFAC1C'];
        const randomColor = colors[Math.floor(seededRandom() * colors.length)];
        const angle = seededRandom() * Math.PI * 2;
        const force = 0.5 + seededRandom() * 2.5;
        this.vx = Math.cos(angle) * force;
        this.vy = Math.sin(angle) * force - 2;
        this.gravity = 0.15;
        this.friction = 0.95;
        this.life = 1.0;
        this.decay = 0.01 + seededRandom() * 0.02;
        this.size = 3 + seededRandom() * 3;
        this.el = document.createElement('div');
        this.el.className = 'particle';
        this.isLanded = false;
        Object.assign(this.el.style, {
            width: `${this.size}px`, height: `${this.size}px`,
            backgroundColor: randomColor, left: '0', top: '0', position: 'absolute',
            borderRadius: '1px'
        });
        const container = document.getElementById(targetCanvasId);
        if (container) container.appendChild(this.el);
        else gameCanvas.appendChild(this.el);
    }

    update() {
        if (this.isLanded) return true;
        this.x += this.vx;
        this.y += this.vy;
        this.vy += this.gravity;
        this.vx *= this.friction;
        this.vy *= this.friction;
        const rotation = this.y * 2;
        if (this.y >= this.groundY || (Math.abs(this.vx) < 0.1 && Math.abs(this.vy) < 0.1)) {
            this.land();
        }
        this.el.style.transform = `translate(${this.x}px, ${this.y}px) rotate(${rotation}deg)`;
        return true;
    }

    land() {
        this.isLanded = true;
        this.el.classList.add('landed');
        this.el.style.transform = `translate(${this.x}px, ${this.groundY}px) rotate(${seededRandom() * 360}deg)`;
        this.el.style.opacity = "0.7";
        this.el.style.transition = "none";
    }
}

class Entity {
    constructor(type, x, y, teamLabel, targetCanvasId = "gameCanvas") {
        const stats = CHAR_TYPES[type];
        this.type = type;
        this.team = teamLabel;
        this.x = x;
        this.y = y;
        this.w = stats.w;
        this.h = stats.h;
        this.hp = stats.hp;
        this.maxHp = stats.hp;
        this.speed = stats.speed;
        this.damage = stats.damage;
        this.kbForce = stats.kbForce;
        this.mass = stats.mass || 1;
        this.role = stats.role || 'default';
        this.category = stats.category;
        this.baseDamage = stats.damage;
        this.baseAttackCooldown = stats.cooldown;
        this.range = stats.range;
        this.splash = stats.splash || 0;
        this.attackCooldown = stats.cooldown;
        this.lastAttackTime = 0;
        this.kb = {x: 0, y: 0};
        this.kbFriction = 0.90;
        this.isDying = false;
        this.exploded = false;
        this.facing = teamLabel === 'A' ? 1 : -1;
        this.isHitVisualActive = false;
        this.walkCycle = seededRandom() * 100;
        this.isMoving = false;
        this.lastSpriteKey = null;
        this.target = null;
        this.targetRefresh = 0;

        this.element = document.createElement("div");
        this.element.className = `entity ${type}`;
        this.isAttackLocked = false;
        Object.assign(this.element.style, {
            width: `${this.w}px`, height: `${this.h}px`,
            position: 'absolute', left: '0', top: '0',
            backgroundSize: 'contain',
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'center bottom',
            zIndex: '10'
        });

        this.hpContainer = document.createElement("div");
        this.hpContainer.className = "hp-bar-container";
        this.hpBar = document.createElement("div");
        this.hpBar.className = "hp-bar-fill";
        this.hpContainer.appendChild(this.hpBar);
        this.element.appendChild(this.hpContainer);
        this.hpTimer = null;

        this.infoCapsule = document.createElement("div");
        this.infoCapsule.className = "entity-info-capsule";

        this.infoCapsule.innerHTML = `
            <div class="entity-team">TEAM ${this.team}</div>
            <div class="entity-life">${Math.ceil(this.hp)} HP</div>`;

        this.element.appendChild(this.infoCapsule);

        this.element.addEventListener('click', (e) => {
            e.stopPropagation();
            this.showInfo();
        });

        const container = document.getElementById(targetCanvasId);
        if (container) container.appendChild(this.element);
        else {
            const fallback = document.getElementById("gameCanvas");
            if (fallback) fallback.appendChild(this.element);
        }
    }

    get center() {
        return {x: this.x + this.w / 2, y: this.y + this.h / 2};
    }

    get radius() {
        return Math.max(this.w, this.h) * 0.4;
    }

    update(dt, areaW, areaH) {
        const frameFactor = dt * 60;

        this.x += this.kb.x * frameFactor;
        this.y += this.kb.y * frameFactor;
        this.kb.x *= Math.pow(this.kbFriction, frameFactor);
        this.kb.y *= Math.pow(this.kbFriction, frameFactor);

        if (this.isHitVisualActive && Math.hypot(this.kb.x, this.kb.y) < 1.0) {
            this.isHitVisualActive = false;
            setTimeout(() => this.element.classList.remove('hit'), 200);
        }

        this.x = Math.max(0, Math.min(this.x, areaW - this.w));
        this.y = Math.max(0, Math.min(this.y, areaH - this.h));

        if (this.isDying && !this.exploded) {
            if (Math.hypot(this.kb.x, this.kb.y) < 0.5) {
                const count = this.type === 'gorille' ? 30 : 12;
                for (let i = 0; i < count; i++) particles.push(new Particle(this.center.x, this.center.y));
                this.exploded = true;
                this.shouldRemove = true;
            }
        }
    }

    draw() {
        let hopY = 0;
        let hopRot = 0;
        let stretch = 1;
        let squash = 1;

        if (this.isMoving && !this.isDying) {
            hopY = Math.abs(Math.sin(this.walkCycle * 10)) * -7;
            hopRot = Math.sin(this.walkCycle * 10) * 5;
            const deformation = hopY * -0.01;
            stretch = 1 + deformation;
            squash = 1 - (deformation * 0.5);
        }

        let state = 'idle';
        if (this.isHitVisualActive) state = 'hit';
        else if (this.element.classList.contains('attacking')) state = 'attack';

        const spriteKey = `${this.type}_${state}`;
        if (this.lastSpriteKey !== spriteKey) {
            const imgObj = ResourceManager.images[spriteKey];
            if (imgObj) {
                this.element.style.backgroundImage = `url('${imgObj.src}')`;
                this.lastSpriteKey = spriteKey;
            }
        }

        const flip = this.facing === -1 ? "scaleX(-1)" : "scaleX(1)";
        this.infoCapsule.style.transform = this.facing === -1 ? 'translate(-50%, -35%) scaleX(-1)' : 'translate(-50%, -35%) scaleX(1)';

        this.element.style.transform =
            `translate(${this.x}px, ${this.y + hopY}px) 
             ${flip} 
             scale(${squash}, ${stretch}) 
             rotate(${hopRot}deg)`;

        this.element.style.zIndex = Math.floor(this.y + this.h);
        if (this.isDying) this.element.style.opacity = "0.4";
    }

    takeDamage(amt, fx, fy, rawForce) {
        if (this.isDying) return;
        this.hp -= amt;
        const effectiveForce = rawForce / this.mass;
        const dx = this.center.x - fx, dy = this.center.y - fy, d = Math.hypot(dx, dy) || 1;
        this.kb.x = (dx / d) * effectiveForce;
        this.kb.y = (dy / d) * effectiveForce;

        if (effectiveForce > 3.5 && !this.isAttackLocked) {
            this.element.classList.add('hit');
            this.isHitVisualActive = true;
            setTimeout(() => {
                this.element.classList.remove('hit');
                this.isHitVisualActive = false;
            }, 450);
        }

        const pct = Math.max(0, (this.hp / this.maxHp) * 100);
        this.hpBar.style.width = `${pct}%`;
        this.hpContainer.classList.remove('hp-low', 'hp-mid');
        if (pct < 30) this.hpContainer.classList.add('hp-low');
        else if (pct < 60) this.hpContainer.classList.add('hp-mid');
        this.hpContainer.style.opacity = "1";

        if (this.hpTimer) clearTimeout(this.hpTimer);
        this.hpTimer = setTimeout(() => {
            if (!this.isDying) this.hpContainer.style.opacity = "0";
        }, 750);

        if (this.hp <= 0) {
            this.isDying = true;
            this.hpContainer.style.opacity = "0";
        }

        if (this.infoCapsule.classList.contains('visible')) {
            this.infoCapsule.innerHTML = `
                <div class="entity-team">TEAM ${this.team}</div>
                <div class="entity-life">${Math.ceil(this.hp)} / ${this.maxHp} HP</div>`;
        }
    }

    showInfo() {
        document.querySelectorAll('.entity-info-capsule').forEach(el => el.classList.remove('visible'));
        this.infoCapsule.classList.add('visible');

        this.infoCapsule.innerHTML = `
        <div class="entity-team">TEAM ${this.team}</div>
        <div class="entity-life">${Math.ceil(this.hp)} / ${this.maxHp} HP</div>`;
    }
}

function spawnArmy(armyConfig, team, startX, endX, areaH) {
    const units = [];

    Object.entries(armyConfig).forEach(([type, count]) => {

        for (let i = 0; i < count; i++) {

            units.push(
                new Entity(
                    type,
                    startX + seededRandom() * (endX - startX),
                    seededRandom() * (areaH - 120),
                    team
                )
            );

        }

    });

    return units;
}

function resolveCollisions(entities) {
    const iterations = 2;
    for (let k = 0; k < iterations; k++) {
        for (let i = 0; i < entities.length; i++) {
            for (let j = i + 1; j < entities.length; j++) {
                const a = entities[i];
                const b = entities[j];

                if (a.isDying || b.isDying) continue;

                const dx = a.center.x - b.center.x;
                const dy = a.center.y - b.center.y;
                const dist = Math.hypot(dx, dy);

                const combinedRadius = (Math.max(a.w, a.h) * 0.5) + (Math.max(b.w, b.h) * 0.5);
                const minDist = combinedRadius * 0.7;

                if (dist < minDist && dist > 0) {
                    const sizeA = (a.w + a.h) / 2;
                    const sizeB = (b.w + b.h) / 2;
                    const sizeRatio = Math.min(sizeA, sizeB) / Math.max(sizeA, sizeB);

                    if (sizeRatio < 0.75) {
                        const smaller = sizeA < sizeB ? a : b;
                        const bigger = sizeA < sizeB ? b : a;

                        const slideForce = 0.15;
                        const overlap = minDist - dist;
                        const nx = (smaller.center.x - bigger.center.x) / dist;
                        const ny = (smaller.center.y - bigger.center.y) / dist;

                        smaller.x += nx * overlap * slideForce;
                        smaller.y += ny * overlap * slideForce;
                        continue;
                    }

                    const overlap = minDist - dist;
                    const nx = dx / dist;
                    const ny = dy / dist;

                    const totalMass = a.mass + b.mass;
                    const mRatioA = b.mass / totalMass;
                    const mRatioB = a.mass / totalMass;

                    const moveX = nx * overlap;
                    const moveY = ny * overlap;

                    a.x += moveX * mRatioA;
                    a.y += moveY * mRatioA;
                    b.x -= moveX * mRatioB;
                    b.y -= moveY * mRatioB;
                }
            }
        }
    }
}

function updateCanvasTransform() {
    const finalScale = baseScale * currentZoom;
    gameCanvas.style.transform = `translate(${translateX}px, ${translateY}px) scale(${finalScale})`;
}

gameArea.addEventListener('mousedown', (e) => {
    isDragging = true;
    startX = e.clientX - translateX;
    startY = e.clientY - translateY;
});

window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    let nextX = e.clientX - startX;
    let nextY = e.clientY - startY;
    const minX = -(gameArea.clientWidth * (currentZoom - 1));
    const minY = -(gameArea.clientHeight * (currentZoom - 1));
    translateX = Math.min(0, Math.max(nextX, minX));
    translateY = Math.min(0, Math.max(nextY, minY));
    updateCanvasTransform();
});

gameArea.addEventListener('click', (e) => {
    if (isDrafting) draftPlaceUnit(e);
    else sandboxPlaceUnit(e);
});

window.addEventListener('mouseup', () => {
    isDragging = false;
});
gameArea.addEventListener('dragstart', (e) => e.preventDefault());

let currentSpeedIndex = 0;
const speeds = [1, 2, 4];

function cycleSpeed() {
    currentSpeedIndex = (currentSpeedIndex + 1) % speeds.length;
    timeScale = speeds[currentSpeedIndex];
    document.getElementById('cycleSpeed').innerText = `x${timeScale}`;
}

let currentZoomIndex = 0;
const zooms = [1, 1.5, 2];

function cycleZoom() {
    currentZoomIndex = (currentZoomIndex + 1) % zooms.length;
    currentZoom = zooms[currentZoomIndex];
    document.getElementById('cycleZoom').innerText = `x${currentZoom}`;
    const minX = -(gameArea.clientWidth * (currentZoom - 1));
    const minY = -(gameArea.clientHeight * (currentZoom - 1));
    translateX = Math.min(0, Math.max(translateX, minX));
    translateY = Math.min(0, Math.max(translateY, minY));
    updateCanvasTransform();
}

function togglePlay() {
    const sandboxUI = document.getElementById('sandboxUI');
    const winModal = document.getElementById('winModal');
    const allEntities = [...teamA, ...teamB];

    if (isPaused && !gameEnded) {
        if (sandboxUI) {
            sandboxUI.classList.add('hidden');
        }

        if (winModal) {
            winModal.classList.add('hidden');
            winModal.style.pointerEvents = "none";
        }

        allEntities.forEach(entity => {
            entity.element.classList.remove('sandbox-preview');
            entity.element.classList.add('visible');
        });

    } else {
        if (sandboxUI) {
            sandboxUI.classList.remove('hidden');
        }

        allEntities.forEach(entity => {
            entity.element.classList.add('sandbox-preview');
        });
    }

    isPaused = !isPaused;
    document.getElementById('playPause').innerText = isPaused ? "REPRENDRE" : "PAUSE";
    document.getElementById('playPause').classList.toggle('paused', isPaused);
}

function createShockwave(x, y, r) {
    const w = document.createElement("div");
    w.className = "shockwave";
    Object.assign(w.style, {left: `${x - r}px`, top: `${y - r}px`, width: `${r * 2}px`, height: `${r * 2}px`});
    gameCanvas.appendChild(w);
    gameArea.classList.remove('shake');
    void gameArea.offsetWidth;
    gameArea.classList.add('shake');
    setTimeout(() => {
        w.style.transform = "scale(1)";
        w.style.opacity = "0";
    }, 10);
    setTimeout(() => {
        w.remove();
        gameArea.classList.remove('shake');
    }, 300);
}

function toggleInfoModal(event) {
    if (event) event.stopPropagation();
    const modal = document.getElementById('infoModal');
    modal.classList.toggle('hidden-modal');
    if (!modal.classList.contains('hidden-modal')) updateInfoContent();
}

function updateInfoContent() {
    const params = new URLSearchParams(window.location.search);
    const combatId = params.get('combat');
    const titleElement = document.getElementById('infoTitle');
    const bodyElement = document.getElementById('infoBody');
    if (combatId && SCENARIOS[combatId]) {
        titleElement.innerText = SCENARIOS[combatId].nom;
        bodyElement.innerHTML = SCENARIOS[combatId].description || "Aucune donnée disponible.";
    } else if (combatId === 'sandbox') {
        titleElement.innerText = "Mode Bac à Sable";
        bodyElement.innerHTML = `
        <div class="info-section">
            <span class="info-tag">DESCRIPTION</span>
            <p>${data.description}</p>
        </div>`;
    }
}

function startHomeDemo() {
    const simuDiv = document.querySelector('.simu');
    if (!simuDiv) return;
    simuDiv.innerHTML = `
        <div class="scene-combat">
            <div class="hero-center">
                <img src="./sprites/gorille/attack.svg" class="sprite-hero yoyo">
            </div>
            <img src="./sprites/adulte/idle.svg" class="attacker pos-top-left yoyo-delay-1">
            <img src="./sprites/adulte/attack.svg" class="attacker pos-bottom-left yoyo-delay-2">
            <img src="./sprites/adulte/idle.svg" class="attacker pos-right yoyo-delay-3">
            <img src="./sprites/adulte/hit.svg" class="attacker pos-knockback">
        </div>
    `;
}


let selectedSandboxTeam = 'A';
let selectedSandboxType = null;

function createSandboxControls() {

    const unitsContainer = document.getElementById('sandboxUnits');
    const teamButtons = document.querySelectorAll('.team-picker');

    teamButtons.forEach(button => {

        button.addEventListener('click', () => {

            teamButtons.forEach(btn =>
                btn.classList.remove('active')
            );

            button.classList.add('active');

            selectedSandboxTeam =
                button.dataset.team;

        });

    });

    unitsContainer.innerHTML = '';

    SANDBOX_TYPES.forEach(type => {

        const card = document.createElement('button');

        card.className = 'sandbox-unit-card';

        card.innerHTML = `
            <img src="./sprites/${type}/idle.svg">
            <span class="sandbox-unit-count">0</span>
        `;

        card.addEventListener('click', () => {

            document
                .querySelectorAll('.sandbox-unit-card')
                .forEach(el =>
                    el.classList.remove('active')
                );

            card.classList.add('active');

            selectedSandboxType = type;

        });

        unitsContainer.appendChild(card);

    });


    updateSandboxCounts();

}

function sandboxPlaceUnit(e) {
    const urlParams = new URLSearchParams(window.location.search);


    if (urlParams.get('combat') !== 'sandbox') return;
    if (!selectedSandboxType) return;
    if (e.target.closest('#sandboxUI')) return;
    if (!isPaused) return;

    const rect = gameArea.getBoundingClientRect();
    const totalScale = baseScale * currentZoom;
    const x = (e.clientX - rect.left - translateX) / totalScale;
    const y = (e.clientY - rect.top - translateY) / totalScale;

    const entity = new Entity(selectedSandboxType, x, y, selectedSandboxTeam);

    entity.x -= entity.w / 2;
    entity.y -= entity.h / 2;

    if (selectedSandboxTeam === 'A') {
        teamA.push(entity);
        sandboxState.teamA[selectedSandboxType]++;
    } else {
        teamB.push(entity);
        sandboxState.teamB[selectedSandboxType]++;
    }

    entity.element.addEventListener('click', (ev) => {
        if (!isPaused) return;
        ev.stopPropagation();
        entity.element.remove();

        if (entity.team === 'A') {
            const index = teamA.indexOf(entity);

            if (index !== -1) {
                teamA.splice(index, 1);
            }

            sandboxState.teamA[entity.type]--;
        } else {
            const index = teamB.indexOf(entity);
            if (index !== -1) {
                teamB.splice(index, 1);
            }
            sandboxState.teamB[entity.type]--;
        }

        updateSandboxCounts();
    });

    entity.draw();
    entity.element.classList.add('visible');
    entity.element.classList.add('sandbox-preview');
    updateSandboxCounts();

}


function updateSandboxCounts() {

    const cards =
        document.querySelectorAll('.sandbox-unit-card');

    cards.forEach((card, index) => {

        const type = SANDBOX_TYPES[index];

        const total =
            sandboxState.teamA[type]
            + sandboxState.teamB[type];

        const counter =
            card.querySelector('.sandbox-unit-count');

        counter.innerText = total;

    });

}


function resetSimulation() {
    gameCanvas.innerHTML = '';
    teamA = [];
    teamB = [];
    particles = [];
    simTime = 0;
    isPaused = true;
    gameEnded = false;
    timeScale = speeds[currentSpeedIndex];

    if (!isMultiplayer) {
        WORLD_WIDTH = gameArea.clientWidth || (window.innerWidth - 96);
        WORLD_HEIGHT = gameArea.clientHeight || (window.innerHeight - 96);
    }

    updateLayoutScale();

    const winModal = document.getElementById('winModal');
    if (winModal) {
        winModal.classList.add('hidden');
        winModal.style.opacity = "0";
        winModal.style.pointerEvents = "none";
    }

    document.getElementById('playPause').innerText = "LANCER";
    document.getElementById('playPause').classList.remove('paused');

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('combat') === 'sandbox') document.querySelector('.btn-info').classList.add('hidden');
    const id = urlParams.get('combat');
    if (!id) return;

    document.getElementById('homeView').style.display = 'none';
    document.getElementById('simuView').style.display = 'flex';

    if (id === 'multiplayer') {
        const sandboxUI = document.getElementById('sandboxUI');
        if (sandboxUI) sandboxUI.style.display = "none";
        return;
    }

    const s = SCENARIOS[id];
    const areaW = WORLD_WIDTH;
    const areaH = WORLD_HEIGHT;
    const sandboxUI = document.getElementById('sandboxUI');

    Object.keys(sandboxState.teamA).forEach(type => {
        sandboxState.teamA[type] = 0;
        sandboxState.teamB[type] = 0;
    });

    updateSandboxCounts();

    if (s.isSandbox || id === 'sandbox') {
        sandboxUI.style.display = "flex";
        sandboxUI.classList.remove('hidden');

        teamA = [];
        teamB = [];
    } else {
        if (sandboxUI) sandboxUI.style.display = "none";
        for (let i = 0; i < s.teamA.count; i++) teamA.push(new Entity(s.teamA.type, 50 + seededRandom() * 50, seededRandom() * (areaH - 100), 'A'));
        for (let i = 0; i < s.teamB.count; i++) teamB.push(new Entity(s.teamB.type, areaW - 150 - seededRandom() * 50, seededRandom() * (areaH - 100), 'B'));
    }
    [...teamA, ...teamB].forEach(e => e.draw());
}


function getNearestEnemy(me, enemies) {

    let nearest = null;
    let minDist = Infinity;

    for (const enemy of enemies) {

        const d = Math.hypot(
            me.center.x - enemy.center.x,
            me.center.y - enemy.center.y
        );

        if (d < minDist) {
            minDist = d;
            nearest = enemy;
        }

    }

    return nearest;
}

function getWeakestEnemy(me, enemies) {

    let weakest = null;
    let minHp = Infinity;

    for (const enemy of enemies) {

        if (enemy.hp < minHp) {
            minHp = enemy.hp;
            weakest = enemy;
        }

    }

    return weakest;
}

function getTankEnemy(me, enemies) {

    let biggest = null;
    let maxMass = -1;

    for (const enemy of enemies) {

        if (enemy.mass > maxMass) {
            maxMass = enemy.mass;
            biggest = enemy;
        }

    }

    return biggest;
}

function chooseTarget(me, enemies) {

    if (
        me.target &&
        !me.target.isDying &&
        enemies.includes(me.target) &&
        simTime < me.targetRefresh
    ) {
        return me.target;
    }

    let newTarget = null;

    switch (me.role) {

        case 'hunter':
            newTarget = getWeakestEnemy(me, enemies);
            break;

        case 'aggressive':
            newTarget = getNearestEnemy(me, enemies);
            break;

        case 'berserk':
            newTarget = enemies[Math.floor(seededRandom() * enemies.length)];
            break;

        case 'tank':
            newTarget = getNearestEnemy(me, enemies);
            break;

        case 'fast':
            newTarget = getWeakestEnemy(me, enemies);
            break;

        case 'swarm':
            newTarget = getTankEnemy(me, enemies);
            break;

        default:
            newTarget = getNearestEnemy(me, enemies);
            break;

    }

    me.target = newTarget;

    me.targetRefresh = simTime + 800;

    return newTarget;
}

function updateLogic(curr, enemy, dt) {
    const areaW = WORLD_WIDTH;
    const areaH = WORLD_HEIGHT;
    const alive = enemy.filter(e => !e.isDying);

    for (let i = curr.length - 1; i >= 0; i--) {
        const m = curr[i];
        if (m.isDying) {
            m.update(dt, areaW, areaH);
            if (m.shouldRemove) {
                m.element.remove();
                curr.splice(i, 1);
            }
            continue;
        }

        const knockbackSpeed = Math.hypot(m.kb.x, m.kb.y);
        const isStunned = knockbackSpeed > 2.0;

        if (!isStunned && alive.length > 0) {
            const target = chooseTarget(m, alive);

            if (!target) continue;

            const centerDist = Math.hypot(
                m.center.x - target.center.x,
                m.center.y - target.center.y
            );

            const combinedRadius =
                (Math.max(m.w, m.h) * 0.5) +
                (Math.max(target.w, target.h) * 0.5);

            const minDist = Math.max( 0, centerDist - combinedRadius );
            const dx = (target.center.x - m.center.x) || 0.01, dy = (target.center.y - m.center.y) || 0.01;

            if (knockbackSpeed < 1.0) {
                let desiredDistance = m.range * 0.7;

                switch (m.role) {

                    case 'tank':
                        desiredDistance = m.range * 0.9;
                        break;

                    case 'fast':
                        desiredDistance = m.range * 0.5;
                        break;

                    case 'hunter':
                        desiredDistance = m.range * 0.4;
                        break;

                    case 'swarm':
                        desiredDistance = m.range * 0.4;
                        break;

                    case 'berserk':
                        desiredDistance = m.range * 0.3;
                        break;

                }

                if (minDist > desiredDistance) {
                    const speedMult = m.speed * dt;
                    const safeDist = Math.max(centerDist, 0.001);
                    m.x += (dx / safeDist) * speedMult;
                    m.y += (dy / safeDist) * speedMult;
                    if (Math.abs(dx) > 15) m.facing = dx > 0 ? 1 : -1;
                    m.isMoving = true;
                    m.walkCycle += dt * (m.speed / 100) * 0.75;
                } else m.isMoving = false;
            } else m.isMoving = false;

            let currentCooldown = m.baseAttackCooldown;
            let finalDamage = m.baseDamage;

            if (m.role === 'swarm') {
                const alliesOnSameTarget = curr.filter(ally => ally !== m && ally.target === target && Math.hypot(ally.x - m.x, ally.y - m.y) < 150).length;
                currentCooldown = Math.max(m.baseAttackCooldown * 0.3, m.baseAttackCooldown * Math.pow(0.85, alliesOnSameTarget));
            }
            else if (m.role === 'berserk') {
                const missingHpPct = 1 - (m.hp / m.maxHp);
                currentCooldown = m.baseAttackCooldown * (1 - (missingHpPct * 0.6));
            }
            else if (m.role === 'hunter') {
                const targetsAlliesNearby = enemy.filter(e => e !== target && !e.isDying && Math.hypot(e.x - target.x, e.y - target.y) < 200).length;
                if (targetsAlliesNearby === 0) finalDamage *= 1.6;
            }

            const typeMult = TYPE_MULTIPLIERS[m.category][target.category] || 1;
            finalDamage *= typeMult;
            const finalKb = m.kbForce * typeMult;

            if (minDist < m.range && simTime - m.lastAttackTime > currentCooldown) {
                const animDur = Math.min(350, currentCooldown - 200);
                m.element.classList.remove('hit');
                m.element.classList.add('attacking');
                setTimeout(() => { if (m && m.element) m.element.classList.remove('attacking'); }, animDur);

                if (m.splash > 0) {
                    const maxR = m.range + m.splash;

                    createShockwave(target.center.x, target.center.y, maxR);

                    alive.forEach(e => {
                        const centerDist = Math.hypot( target.center.x - e.center.x, target.center.y - e.center.y );
                        const combinedRadius = (Math.max(m.w, m.h) * 0.5) + (Math.max(e.w, e.h) * 0.5);
                        const d = Math.max( 0, centerDist - combinedRadius );

                        if (d < maxR) {
                            const ratio = Math.max(0, 1 - d / maxR);
                            const splashTypeMult = TYPE_MULTIPLIERS[m.category][e.category] || 1;

                            e.takeDamage((finalDamage * ratio) * splashTypeMult, m.center.x, m.center.y, (finalKb * ratio) * splashTypeMult);
                        }
                    });
                } else {
                    target.takeDamage(finalDamage, m.center.x, m.center.y, finalKb);
                }
                m.lastAttackTime = simTime;
            }
        } else m.isMoving = false;

        m.update(dt, areaW, areaH);
    }
}

function showVictory(msg) {
    if (gameEnded) return;
    gameEnded = true;
    const winModal = document.getElementById('winModal');
    const winTitle = document.getElementById('winTitle');
    const winSurvivors = document.getElementById('winSurvivors');
    const winTime = document.getElementById('winTime');

    if (winModal && winTitle) {
        let finalMsg = msg;
        const aliveA = teamA.filter(e => !e.isDying);
        const aliveB = teamB.filter(e => !e.isDying);
        const winners = aliveA.length > 0 ? aliveA : aliveB;

        if (winners.length > 0) {
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('combat') === 'sandbox') {
                const winningTeam = aliveA.length > 0 ? "TEAM A" : "TEAM B";
                finalMsg = `VICTOIRE DE LA ${winningTeam} !`;
            } else {
                const type = winners[0].type.toLowerCase();
                const det = winners.length > 1 ? "DES" : (/^[aeiouy]/i.test(type) ? "DE L'" : "DU");
                finalMsg = `VICTOIRE ${det} ${type.toUpperCase()}${winners.length > 1 ? "S" : ""} !`;
            }

        } else if (msg !== "ÉGALITÉ !") {
            finalMsg = "MATCH NUL !";
        }

        winTitle.innerText = finalMsg;
        const totalAlive = aliveA.length + aliveB.length;
        if (winSurvivors) winSurvivors.innerText = `Survivants: ${totalAlive}`;
        if (winTime) winTime.innerText = `Temps réel: ${(simTime / 1000).toFixed(1)}s`;
        winModal.classList.remove('hidden');
        winModal.style.opacity = "1";
        winModal.style.pointerEvents = "auto";

        if (isMultiplayer) {
            let roundWinner = 'DRAW';
            if (aliveA.length > 0 && aliveB.length === 0) roundWinner = 'A';
            if (aliveB.length > 0 && aliveA.length === 0) roundWinner = 'B';

            socket.send(JSON.stringify({ type: 'round_end', winner: roundWinner }));
            winTitle.innerText = roundWinner === myTeam ? "MANCHE GAGNÉE !" : (roundWinner === 'DRAW' ? "ÉGALITÉ" : "MANCHE PERDUE");
            if (winSurvivors) winSurvivors.innerText = "La prochaine manche va démarrer...";
        }

        timeScale = .5;
    }
}

document.addEventListener('click', () => {

    document
        .querySelectorAll('.entity-info-capsule')
        .forEach(el => el.classList.remove('visible'));

});


function animateHomeIntro() {
    const left = document.querySelector('.left');
    const simu = document.querySelector('.simu');
    const cards = document.querySelectorAll('.simulation');

    requestAnimationFrame(() => {
        left.classList.add('show');
        simu.classList.add('show');
    });

    setTimeout(() => {
        cards.forEach((card, index) => {
            card.style.transitionDelay = `${index * 0.1}s`;
            card.classList.add('show');
        });
    }, 400);
}

function updateDraftFeedback() {
    let feedbackEl = document.getElementById('draftFeedback');

    if (!feedbackEl) {
        const draftUI = document.getElementById('draftUI');
        feedbackEl = document.createElement('div');
        feedbackEl.id = 'draftFeedback';
        feedbackEl.className = 'draft-feedback hidden';
        draftUI.appendChild(feedbackEl);
    }

    if (draftArmy.length === 0) {
        feedbackEl.classList.add('hidden');
        return;
    }

    const counts = { humain: 0, animal: 0, arme: 0, heros: 0 };
    draftArmy.forEach(u => counts[CHAR_TYPES[u.type].category]++);

    const total = draftArmy.length;
    let maxType = '', maxCount = 0;

    for (let c in counts) {
        if (counts[c] > maxCount) {
            maxCount = counts[c];
            maxType = c;
        }
    }

    feedbackEl.classList.remove('hidden', 'warning', 'good');

    if (maxCount / total > 0.7 && total >= 3) {
        feedbackEl.innerHTML = `⚠️ Armée très vulnérable aux contres`;
        feedbackEl.classList.add('warning');
    }
    else if (Object.values(counts).filter(v => v > 0).length >= 3) {
        feedbackEl.innerHTML = `✅ Bonne synergie tactique`;
        feedbackEl.classList.add('good');
    } else {
        feedbackEl.classList.add('hidden');
    }
}

let currentSeed = 12345;

function mulberry32(a) {
    return function() {
        var t = a += 0x6D2B79F5;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
}

let seededRandom = mulberry32(currentSeed);


function createDraftControls() {
    const unitsContainer = document.getElementById('draftUnits');
    unitsContainer.innerHTML = '';
    currentBudget = MAX_BUDGET;
    draftArmy = [];
    document.getElementById('currentBudget').innerText = currentBudget;
    document.getElementById('btnDraftReady').innerText = "PRÊT AU COMBAT";
    document.getElementById('btnDraftReady').disabled = false;

    SANDBOX_TYPES.forEach(type => {
        const cost = CHAR_TYPES[type].cost;
        const card = document.createElement('button');
        card.className = 'sandbox-unit-card draft-card';
        card.innerHTML = `
            <img src="./sprites/${type}/idle.svg">
            <span class="sandbox-unit-cost">${cost}¢</span>
            <span class="sandbox-unit-count">0</span>
        `;
        card.addEventListener('click', () => {
            document.querySelectorAll('.draft-card').forEach(el => el.classList.remove('active'));
            card.classList.add('active');
            selectedSandboxType = type;
        });
        unitsContainer.appendChild(card);
    });

    selectedSandboxType = 'adulte';
    unitsContainer.firstChild.classList.add('active');

    updateDraftCounts();
}

function draftPlaceUnit(e) {
    if (!selectedSandboxType || !isDrafting) return;
    if (e.target.closest('#ui')) return;

    const rect = gameArea.getBoundingClientRect();
    const totalScale = baseScale * currentZoom;
    const x = (e.clientX - rect.left - translateX) / totalScale;
    const y = (e.clientY - rect.top - translateY) / totalScale;

    const limitX = WORLD_WIDTH / 2;
    if (myTeam === 'A' && x > limitX - 50) return;
    if (myTeam === 'B' && x < limitX + 50) return;

    const cost = CHAR_TYPES[selectedSandboxType].cost;
    if (currentBudget - cost < 0) return;

    currentBudget -= cost;
    document.getElementById('currentBudget').innerText = currentBudget;

    const entity = new Entity(selectedSandboxType, x, y, myTeam);
    entity.x -= entity.w / 2;
    entity.y -= entity.h / 2;
    draftArmy.push(entity);

    entity.element.addEventListener('click', (ev) => {
        if (!isDrafting) return;
        ev.stopPropagation();
        entity.element.remove();
        const index = draftArmy.indexOf(entity);
        if (index !== -1) draftArmy.splice(index, 1);
        currentBudget += CHAR_TYPES[entity.type].cost;
        document.getElementById('currentBudget').innerText = currentBudget;
        updateDraftCounts();
        // updateDraftFeedback();
    });

    entity.draw();
    entity.element.classList.add('visible', 'sandbox-preview');
    updateDraftCounts();
    // updateDraftFeedback();
}

function sendDraftReady() {
    const payload = draftArmy.map(e => ({ type: e.type, x: e.x, y: e.y }));
    socket.send(JSON.stringify({ type: 'submit_draft', army: payload }));

    document.getElementById('btnDraftReady').innerText = "EN ATTENTE...";
    document.getElementById('btnDraftReady').disabled = true;

    gameCanvas.innerHTML = '';
}

function updateDraftCounts() {
    const cards = document.querySelectorAll('.draft-card');
    cards.forEach((card, index) => {
        const type = SANDBOX_TYPES[index];
        const total = draftArmy.filter(e => e.type === type).length;
        card.querySelector('.sandbox-unit-count').innerText = total;
    });
}


function updateLayoutScale() {
    const containerW = gameArea.clientWidth;
    const containerH = gameArea.clientHeight;

    baseScale = Math.min(
        containerW / WORLD_WIDTH,
        containerH / WORLD_HEIGHT
    );

    gameCanvas.style.width = `${WORLD_WIDTH}px`;
    gameCanvas.style.height = `${WORLD_HEIGHT}px`;

    updateCanvasTransform();
}

window.addEventListener('resize', updateLayoutScale);




function initMultiplayer() {
    const lobbySetup = document.getElementById('lobbySetup');
    const lobbyWaiting = document.getElementById('lobbyWaiting');
    const winModal = document.getElementById('winModal');

    if (lobbySetup) lobbySetup.classList.remove('hidden');
    if (lobbyWaiting) lobbyWaiting.classList.add('hidden');
    if (winModal) winModal.classList.add('hidden');

    const mainActions = document.querySelector('.main-actions');
    if (mainActions) mainActions.style.display = 'none';

    const speedControl = document.getElementById('cycleSpeed');
    if (speedControl) speedControl.closest('.control-group-mini').style.display = 'none';

    resetSimulation();
    isMultiplayer = true;

    const serverUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'ws://localhost:3000'
        : `wss://${window.location.hostname}`;

    socket = new WebSocket(serverUrl);

    socket.onmessage = (event) => {
        const data = JSON.parse(event.data);

        if (data.type === 'joined') {
            if (lobbySetup) lobbySetup.classList.add('hidden');
            if (lobbyWaiting) lobbyWaiting.classList.remove('hidden');
            document.getElementById('roomDisplay').innerText = "ID Salle : " + data.roomId;
            myTeam = data.team;
        }

        if (data.type === 'error') {
            alert(data.message);
            window.location.reload();
        }

        if (data.type === 'start_draft') {
            WORLD_WIDTH = data.worldWidth;
            WORLD_HEIGHT = data.worldHeight;

            switchView('simuView');
            resetSimulation();

            isDrafting = true;
            createDraftControls();

            document.getElementById('draftUI').classList.remove('hidden');
            document.getElementById('arenaDivider').classList.remove('hidden');
            document.getElementById('multiplayerScore').classList.remove('hidden');
            document.getElementById('currentRoundDisplay').innerText = data.round;
            document.getElementById('scoreMe').innerText = data.scores[myTeam];
            document.getElementById('scoreEnemy').innerText = data.scores[myTeam === 'A' ? 'B' : 'A'];
        }

        if (data.type === 'start_battle') {
            isDrafting = false;
            document.getElementById('draftUI').classList.add('hidden');
            document.getElementById('arenaDivider').classList.add('hidden');

            seededRandom = mulberry32(data.seed);
            resetSimulation();

            teamA = data.armyA.map(u => new Entity(u.type, u.x, u.y, 'A'));
            teamB = data.armyB.map(u => new Entity(u.type, u.x, u.y, 'B'));

            const allEntities = [...teamA, ...teamB];
            allEntities.forEach(e => e.draw());

            setTimeout(() => {
                allEntities.forEach(e => { if(e.element) e.element.style.opacity = "1"; });
            }, 50);

            gameEnded = false;
            isPaused = false;
            lastTime = performance.now();
            requestAnimationFrame(loop);
        }

        if (data.type === 'match_over') {
            gameEnded = true;
            isPaused = true;
            document.getElementById('multiplayerScore').classList.add('hidden');

            const winModal = document.getElementById('winModal');
            const winTitle = document.getElementById('winTitle');
            const winSurvivors = document.getElementById('winSurvivors');

            winModal.classList.remove('hidden');
            winModal.style.opacity = "1";
            winModal.style.pointerEvents = "auto";

            if (data.winner === myTeam) {
                winTitle.innerText = "VICTOIRE DU MATCH !";
                winTitle.style.color = "#2ecc71";
            } else {
                winTitle.innerText = "DÉFAITE...";
                winTitle.style.color = "#e74c3c";
            }

            winSurvivors.innerText = `Score Final: ${data.scores[myTeam]} - ${data.scores[myTeam === 'A' ? 'B' : 'A']}`;
            document.getElementById('winTime').innerText = "Retour à l'accueil...";
            setTimeout(() => window.location.href = "index.html", 5000);
        }
    };
}

function requestCreateRoom() {
    socket.send(JSON.stringify({ type: 'create_room' }));
}

function requestJoinRoom() {
    const roomId = document.getElementById('roomInput').value;
    socket.send(JSON.stringify({ type: 'join_room', roomId: roomId }));
}

function sendReady() {
    const currentW = gameArea.clientWidth;
    const currentH = gameArea.clientHeight;

    socket.send(JSON.stringify({
        type: 'ready',
        width: currentW,
        height: currentH
    }));

    document.getElementById('readyBtn').disabled = true;
    document.getElementById('readyBtn').innerText = "En attente de l'autre joueur...";
}

function switchView(targetView) {
    const homeView = document.getElementById('homeView');
    const multiplayerView = document.getElementById('multiplayerView');
    const simuView = document.getElementById('simuView');

    if (homeView) homeView.style.display = 'none';
    if (multiplayerView) multiplayerView.style.display = 'none';
    if (simuView) simuView.style.display = 'none';

    switch (targetView) {
        case 'homeView':
            if (homeView) homeView.style.display = 'block';
            break;
        case 'multiplayerView':
            if (multiplayerView) multiplayerView.style.display = 'flex';
            break;
        case 'gameArea':
        case 'simuView':
            if (simuView) simuView.style.display = 'block';
            setTimeout(updateLayoutScale, 10);
            break;
        default:
            console.warn(`La vue demandée "${targetView}" n'existe pas.`);
            if (homeView) homeView.style.display = 'block';
            break;
    }
}


let accumulator = 0;
const FIXED_DT = 0.016666;

function loop(t) {
    let realDt = Math.min(0.1, (t - lastTime) / 1000);
    lastTime = t;
    particles = particles.filter(p => p.update());

    if (!isPaused) {
        let currentSlowMo = (teamA.filter(e => !e.isDying).length === 0 || teamB.filter(e => !e.isDying).length === 0) ? 0.25 : 1;

        if (isMultiplayer) {
            accumulator += realDt;

            while (accumulator >= FIXED_DT) {
                simTime += FIXED_DT * 1000;

                updateLogic(teamA, teamB, FIXED_DT);
                updateLogic(teamB, teamA, FIXED_DT);

                const allEntities = [...teamA, ...teamB];
                resolveCollisions(allEntities);

                accumulator -= FIXED_DT;
            }

            const allEntities = [...teamA, ...teamB];
            allEntities.forEach(e => e.draw());

        } else {
            let dt = realDt * timeScale * currentSlowMo;
            simTime += dt * 1000;

            updateLogic(teamA, teamB, dt);
            updateLogic(teamB, teamA, dt);

            const allEntities = [...teamA, ...teamB];
            resolveCollisions(allEntities);

            allEntities.forEach(e => e.draw());
        }

        if (!gameEnded && simTime > 500) {
            const aliveA = teamA.filter(e => !e.isDying).length;
            const aliveB = teamB.filter(e => !e.isDying).length;
            if (aliveA === 0 && aliveB === 0) showVictory("ÉGALITÉ !");
            else if (aliveA > 0 && aliveB === 0) showVictory("A");
            else if (aliveB > 0 && aliveA === 0) showVictory("B");
        }
    }

    const countA = document.getElementById("countA");
    const countB = document.getElementById("countB");
    if (countA) countA.innerText = teamA.filter(e => !e.isDying).length;
    if (countB) countB.innerText = teamB.filter(e => !e.isDying).length;

    requestAnimationFrame(loop);
}


window.addEventListener('load', async () => {

    randomizeBootSprite();
    await runBootSequence(
        ResourceManager.init()
    );

    const urlParams = new URLSearchParams(window.location.search);

    if (window.innerWidth <= 768 && (urlParams.get('combat') === 'multiplayer' || urlParams.get('combat') === 'sandbox')) {
        window.location.replace('index.html');
        return;
    }

    if (urlParams.get('combat') === 'multiplayer') {
        switchView('multiplayerView');
        initMultiplayer();
    } else if (urlParams.has('combat')) {
        switchView('simuView');
        resetSimulation();
        createSandboxControls();
    } else {
        switchView('homeView');
        startHomeDemo();
    }

    requestAnimationFrame(loop);

    requestAnimationFrame(() => {
        if (bootScreen) bootScreen.classList.add('hide');
        if (typeof animateHomeIntro === 'function') animateHomeIntro();
    });
});