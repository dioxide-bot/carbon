import { store } from '../state/store';
import {
  cm360ToGameSens,
  cm360ToInches,
  computeMdhAdsMultiplier,
  computeVerticalFovDeg,
  GAME_PRESETS,
  gameSensToCm360,
  getGameById,
} from '../data/games';
import { audioEngine } from '../engine/AudioEngine';
import {
  CrosshairConfig,
  FovType,
  HitSoundType,
  StretchedAspect,
  VisualConfig,
} from '../types';

interface ConverterLocalState {
  initialized: boolean;
  lastSettingsSig: string;
  srcGameId: string;
  srcSens: number;
  srcDpi: number;
  dstGameId: string;
  dstDpi: number;
  hipFov: number;
  adsFov: number;
  mdhCoeff: number;
}

const converterState: ConverterLocalState = {
  initialized: false,
  lastSettingsSig: '',
  srcGameId: 'valorant',
  srcSens: 0.325,
  srcDpi: 800,
  dstGameId: 'cs2',
  dstDpi: 800,
  hipFov: 103,
  adsFov: 89.56,
  mdhCoeff: 0,
};

interface CrosshairPreset {
  id: string;
  label: string;
  config: CrosshairConfig;
}

const CROSSHAIR_PRESETS: CrosshairPreset[] = [
  {
    id: 'carbon-1px',
    label: 'CARBON Pro 1px',
    config: {
      color: '#00FF9C',
      opacity: 0.95,
      length: 5,
      thickness: 1,
      offset: 3,
      centerDot: true,
      dotSize: 1,
      outline: true,
      outlineOpacity: 0.85,
      tShape: false,
    },
  },
  {
    id: 'val-dot',
    label: 'Valorant Dot',
    config: {
      color: '#FFFFFF',
      opacity: 1,
      length: 0,
      thickness: 1,
      offset: 0,
      centerDot: true,
      dotSize: 3,
      outline: true,
      outlineOpacity: 0.9,
      tShape: false,
    },
  },
  {
    id: 'cyan-classic',
    label: 'Cyan Classic',
    config: {
      color: '#00D1FF',
      opacity: 0.95,
      length: 6,
      thickness: 2,
      offset: 4,
      centerDot: false,
      dotSize: 1,
      outline: true,
      outlineOpacity: 0.8,
      tShape: false,
    },
  },
  {
    id: 'amber-t',
    label: 'Amber T-Shape',
    config: {
      color: '#F5A623',
      opacity: 0.95,
      length: 6,
      thickness: 2,
      offset: 3,
      centerDot: true,
      dotSize: 2,
      outline: true,
      outlineOpacity: 0.85,
      tShape: true,
    },
  },
];

interface ArenaThemePreset {
  id: string;
  label: string;
  patch: Pick<VisualConfig, 'arenaBg' | 'wallColor' | 'gridColor' | 'targetColor' | 'targetHitColor'>;
}

const ARENA_THEME_PRESETS: ArenaThemePreset[] = [
  {
    id: 'carbon-graphite',
    label: 'Carbon Graphite',
    patch: {
      arenaBg: '#0B0E14',
      wallColor: '#131823',
      gridColor: 'rgba(130, 152, 188, 0.14)',
      targetColor: '#FF5A1F',
      targetHitColor: '#00D1FF',
    },
  },
  {
    id: 'arctic-slate',
    label: 'Arctic Slate',
    patch: {
      arenaBg: '#161D2B',
      wallColor: '#243044',
      gridColor: 'rgba(203, 213, 225, 0.16)',
      targetColor: '#00D1FF',
      targetHitColor: '#18C964',
    },
  },
  {
    id: 'high-vis-tactical',
    label: 'High-Vis Tactical',
    patch: {
      arenaBg: '#07090D',
      wallColor: '#10141C',
      gridColor: 'rgba(245, 166, 35, 0.12)',
      targetColor: '#F5A623',
      targetHitColor: '#FF2E63',
    },
  },
];

const FOV_TYPE_OPTIONS: { value: FovType; label: string }[] = [
  { value: 'valorant', label: 'VALORANT (16:9 Hor+)' },
  { value: 'overwatch', label: 'Overwatch 2 / COD / FN (16:9 Hor+)' },
  { value: 'cs2', label: 'CS2 / Quake (4:3 Hor+)' },
  { value: 'apex', label: 'Apex Legends (4:3 Hor+)' },
  { value: 'vertical', label: 'Vertical FOV (R6 / Finals / BF)' },
];

const STRETCHED_ASPECT_OPTIONS: { value: StretchedAspect; label: string; ratioNote: string }[] = [
  { value: '16:9', label: '16:9 Native', ratioNote: '1.00× unstretched' },
  { value: '16:10', label: '16:10 Stretched', ratioNote: '1.11× wider targets' },
  { value: '4:3', label: '4:3 Classic Stretched', ratioNote: '1.33× CS pro feel' },
  { value: '5:4', label: '5:4 Wide Stretched', ratioNote: '1.42× horizontal stretch' },
  { value: '1:1', label: '1:1 Extreme Stretched', ratioNote: '1.78× maximum width' },
];

const HIT_SOUND_OPTIONS: { value: HitSoundType; label: string; desc: string }[] = [
  { value: 'carbon', label: 'CARBON Click', desc: 'Sharp high-frequency triangle snap' },
  { value: 'crisp', label: 'Crisp Sine', desc: 'Clean surgical hitmarker ping' },
  { value: 'valorant', label: 'Tactical Snap', desc: 'Bandpassed metallic confirm' },
  { value: 'bubble', label: 'Bubble Pop', desc: 'Upward resonant pop' },
  { value: 'thud', label: 'Heavy Thud', desc: 'Low-end kinetic impact' },
];

const MDH_METHODS: { coeff: number; label: string; desc: string }[] = [
  { coeff: 0, label: '0% Focal Length', desc: 'Matches micro-tracking angular speed at screen center' },
  { coeff: 0.75, label: '75% MDH', desc: 'Balanced flick feel across mid-screen horizontal distance' },
  { coeff: 1, label: '100% MDH', desc: 'Matches full horizontal edge-to-edge flick distance' },
];

function syncConverterFromSettings(): void {
  const { settings } = store.getState();
  const sig = `${settings.activeGameId}|${settings.dpi}|${settings.cm360}`;
  if (!converterState.initialized || converterState.lastSettingsSig !== sig) {
    const srcGame = getGameById(settings.activeGameId);
    converterState.srcGameId = srcGame.id;
    converterState.srcDpi = settings.dpi;
    converterState.srcSens = cm360ToGameSens(settings.cm360, srcGame.id, settings.dpi);
    converterState.dstDpi = settings.dpi;
    if (!converterState.initialized || converterState.dstGameId === srcGame.id) {
      converterState.dstGameId = srcGame.id === 'valorant' ? 'cs2' : 'valorant';
    }
    const dstGame = getGameById(converterState.dstGameId);
    converterState.hipFov = dstGame.defaultFov;
    converterState.adsFov = dstGame.defaultAdsFov;
    converterState.initialized = true;
    converterState.lastSettingsSig = sig;
  }
}

function formatSens(val: number, decimals: number): string {
  return Number.isFinite(val) ? val.toFixed(decimals) : '0';
}

function computeConverterMetrics() {
  const srcGame = getGameById(converterState.srcGameId);
  const dstGame = getGameById(converterState.dstGameId);
  const safeSrcDpi = Math.max(100, Math.min(32000, converterState.srcDpi || 800));
  const safeDstDpi = Math.max(100, Math.min(32000, converterState.dstDpi || 800));
  const safeSrcSens = Math.max(0.0001, converterState.srcSens || 0.0001);

  const cm360 = gameSensToCm360(safeSrcSens, srcGame.id, safeSrcDpi);
  const in360 = cm360ToInches(cm360);
  const targetSens = cm360ToGameSens(cm360, dstGame.id, safeDstDpi);
  const targetEdpi = dstGame.id === 'carbon' ? null : Math.round(targetSens * safeDstDpi);
  const degPerMm = 360 / (Math.max(0.1, cm360) * 10);

  const clampedHip = Math.max(20, Math.min(160, converterState.hipFov || 103));
  const clampedAds = Math.max(5, Math.min(160, converterState.adsFov || 60));
  const adsMultiplier = computeMdhAdsMultiplier(clampedHip, clampedAds, converterState.mdhCoeff);
  const adsCm360 = adsMultiplier > 0.0001 ? cm360 / adsMultiplier : cm360;

  return {
    srcGame,
    dstGame,
    safeSrcDpi,
    safeDstDpi,
    cm360,
    in360,
    targetSens,
    targetEdpi,
    degPerMm,
    adsMultiplier,
    adsCm360,
  };
}

function buildAllGamesRowsHtml(cm360: number, targetDpi: number, selectedGameId: string): string {
  return GAME_PRESETS.map((g) => {
    const eqSens = cm360ToGameSens(cm360, g.id, targetDpi);
    const edpiStr = g.id === 'carbon' ? 'Universal' : Math.round(eqSens * targetDpi).toLocaleString();
    const [minRec, maxRec] = g.recommendedRangeCm;
    let rangeBadge = `<span class="badge badge-green">IN RANGE</span>`;
    if (cm360 < minRec) {
      rangeBadge = `<span class="badge badge-amber">FASTER</span>`;
    } else if (cm360 > maxRec) {
      rangeBadge = `<span class="badge badge-cyan">SLOWER</span>`;
    }
    const isTarget = g.id === selectedGameId;
    return `
      <tr class="${isTarget ? 'selected' : ''}" data-ref-game="${g.id}" style="cursor:pointer;">
        <td>
          <div class="row" style="gap:8px;">
            <span class="badge ${isTarget ? 'badge-orange' : ''}">${g.shortName}</span>
            <strong style="font-size:13px;">${g.name}</strong>
          </div>
        </td>
        <td class="mono" style="font-weight:700;color:${isTarget ? 'var(--accent-orange)' : 'var(--text-primary)'};">
          ${formatSens(eqSens, g.sensDecimals)}${g.id === 'carbon' ? ' cm' : ''}
        </td>
        <td class="mono text-muted">${edpiStr}</td>
        <td class="mono" style="color:var(--text-secondary);">${g.defaultFov}° (${g.fovType})</td>
        <td>
          <div class="row" style="gap:6px;">
            <span class="mono" style="font-size:11.5px;color:var(--text-secondary);">${minRec}–${maxRec} cm</span>
            ${rangeBadge}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

export function renderConverterView(
  container: HTMLElement,
  actions: { notify: (msg: string) => void }
): void {
  syncConverterFromSettings();
  const m = computeConverterMetrics();

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Sensitivity &amp; FOV Converter</h1>
        <p class="page-subtitle">True 1:1 physical mouse distance matching across 12 competitive FPS titles with Focal-Length &amp; MDH scope scaling.</p>
      </div>
      <div class="row">
        <button class="btn" id="conv-swap-btn">⇄ Swap Games</button>
        <button class="btn btn-primary" id="conv-apply-btn">Apply to CARBON Trainer</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:16px;">
      <div class="kpi-card" style="border-color:rgba(255,90,31,0.45);background:linear-gradient(180deg,rgba(255,90,31,0.1) 0%,var(--bg-surface) 100%);">
        <span class="kpi-label" id="conv-kpi-target-label">Target Sens (${m.dstGame.shortName})</span>
        <span class="kpi-value text-orange" id="conv-kpi-target-sens">${formatSens(m.targetSens, m.dstGame.sensDecimals)}${m.dstGame.id === 'carbon' ? ' cm' : ''}</span>
        <span class="kpi-sub mono" id="conv-kpi-target-sub">${m.dstGame.name} @ ${m.safeDstDpi} DPI</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Universal cm/360°</span>
        <span class="kpi-value text-cyan" id="conv-kpi-cm360">${m.cm360.toFixed(2)}</span>
        <span class="kpi-sub">Centimeters per full turn</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Inches / 360°</span>
        <span class="kpi-value" id="conv-kpi-in360">${m.in360.toFixed(2)}"</span>
        <span class="kpi-sub">Imperial mousepad travel</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Effective DPI (eDPI)</span>
        <span class="kpi-value text-green" id="conv-kpi-edpi">${m.targetEdpi !== null ? m.targetEdpi.toLocaleString() : '—'}</span>
        <span class="kpi-sub mono" id="conv-kpi-edpi-sub">${m.dstGame.id === 'carbon' ? 'Native physical cm/360' : `${m.dstGame.shortName} sens × ${m.safeDstDpi} DPI`}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Angular Rate (deg/mm)</span>
        <span class="kpi-value" id="conv-kpi-degmm">${m.degPerMm.toFixed(3)}°</span>
        <span class="kpi-sub mono">360 / (cm/360 × 10)</span>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <div class="card stack-md">
        <div class="card-header" style="margin-bottom:0;">
          <span class="card-title">Hipfire Sensitivity Converter</span>
          <span class="badge badge-cyan">1:1 PHYSICAL MATCH</span>
        </div>

        <div class="grid-2">
          <div class="stack-sm" style="padding:12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;">
            <div class="row-between">
              <span class="badge">FROM · SOURCE</span>
              <span class="mono text-muted" style="font-size:11px;" id="conv-src-yaw">yaw ${m.srcGame.yawDegPerCount}°</span>
            </div>
            <div class="field">
              <label for="conv-src-game">Source Game</label>
              <select class="select" id="conv-src-game">
                ${GAME_PRESETS.map(
                  (g) => `<option value="${g.id}" ${g.id === converterState.srcGameId ? 'selected' : ''}>${g.name}</option>`
                ).join('')}
              </select>
            </div>
            <div class="field">
              <label for="conv-src-sens">
                <span id="conv-src-sens-label">${m.srcGame.id === 'carbon' ? 'Source cm/360' : 'Source In-Game Sensitivity'}</span>
              </label>
              <input type="number" class="input mono" id="conv-src-sens" step="any" min="0.001" value="${converterState.srcSens}" />
            </div>
            <div class="field">
              <label for="conv-src-dpi">Source Mouse DPI</label>
              <input type="number" class="input mono" id="conv-src-dpi" step="50" min="100" max="32000" value="${converterState.srcDpi}" />
            </div>
          </div>

          <div class="stack-sm" style="padding:12px;background:var(--bg-obsidian);border:1px solid rgba(255,90,31,0.3);border-radius:8px;">
            <div class="row-between">
              <span class="badge badge-orange">TO · TARGET</span>
              <span class="mono text-muted" style="font-size:11px;" id="conv-dst-yaw">yaw ${m.dstGame.yawDegPerCount}°</span>
            </div>
            <div class="field">
              <label for="conv-dst-game">Target Game</label>
              <select class="select" id="conv-dst-game">
                ${GAME_PRESETS.map(
                  (g) => `<option value="${g.id}" ${g.id === converterState.dstGameId ? 'selected' : ''}>${g.name}</option>`
                ).join('')}
              </select>
            </div>
            <div class="field">
              <label for="conv-dst-dpi">Target Mouse DPI</label>
              <input type="number" class="input mono" id="conv-dst-dpi" step="50" min="100" max="32000" value="${converterState.dstDpi}" />
            </div>
            <div class="field">
              <label>Converted Output</label>
              <div class="row" style="gap:6px;">
                <input type="text" class="input mono text-orange" id="conv-dst-output" readonly value="${formatSens(m.targetSens, m.dstGame.sensDecimals)}" style="font-weight:700;" />
                <button class="btn btn-sm" id="conv-copy-btn" title="Copy target sensitivity">Copy</button>
              </div>
            </div>
          </div>
        </div>

        <div class="row-between" style="padding-top:4px;">
          <span style="font-size:12px;color:var(--text-secondary);">
            Updates CARBON Trainer active game, DPI, and exact physical cm/360°.
          </span>
          <div class="row">
            <button class="btn btn-sm" id="conv-swap-inline">⇄ Swap</button>
            <button class="btn btn-sm btn-cyan" id="conv-apply-inline">Apply to CARBON Trainer</button>
          </div>
        </div>
      </div>

      <div class="card stack-md">
        <div class="card-header" style="margin-bottom:0;">
          <span class="card-title">ADS / Scope Focal-Length &amp; MDH Converter</span>
          <button class="btn btn-ghost btn-sm" id="conv-sync-fov-btn" title="Load Target Game default Hipfire & ADS FOV">Load ${m.dstGame.shortName} FOV</button>
        </div>

        <div class="grid-2">
          <div class="field">
            <label for="conv-hip-fov">Hipfire FOV (°)</label>
            <input type="number" class="input mono" id="conv-hip-fov" step="0.1" min="40" max="150" value="${converterState.hipFov}" />
          </div>
          <div class="field">
            <label for="conv-ads-fov">ADS / Zoom FOV (°)</label>
            <input type="number" class="input mono" id="conv-ads-fov" step="0.1" min="5" max="140" value="${converterState.adsFov}" />
          </div>
        </div>

        <div class="field">
          <label>Monitor Distance Horizontal (MDH) Method</label>
          <div class="chip-bar" id="conv-mdh-chips">
            ${MDH_METHODS.map(
              (method) => `
              <button type="button" class="chip ${Math.abs(converterState.mdhCoeff - method.coeff) < 0.01 ? 'active' : ''}" data-mdh-coeff="${method.coeff}">
                ${method.label}
              </button>
            `
            ).join('')}
          </div>
        </div>

        <div class="grid-2" style="padding:12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;">
          <div>
            <div class="kpi-label">Exact ADS Multiplier</div>
            <div class="mono text-cyan" id="conv-ads-mult" style="font-size:24px;font-weight:700;margin-top:2px;">${m.adsMultiplier.toFixed(4)}</div>
            <div style="font-size:11.5px;color:var(--text-secondary);" id="conv-ads-method-desc">
              ${MDH_METHODS.find((x) => Math.abs(x.coeff - converterState.mdhCoeff) < 0.01)?.desc ?? ''}
            </div>
          </div>
          <div class="stack-sm" style="justify-content:center;">
            <div class="row-between" style="font-size:12.5px;">
              <span class="text-muted">ADS cm/360°</span>
              <strong class="mono" id="conv-ads-cm360">${m.adsCm360.toFixed(2)} cm</strong>
            </div>
            <div class="row-between" style="font-size:12.5px;">
              <span class="text-muted">Zoom Ratio</span>
              <strong class="mono" id="conv-ads-zoom">${(converterState.hipFov / Math.max(1, converterState.adsFov)).toFixed(2)}×</strong>
            </div>
            <button class="btn btn-sm" id="conv-save-ads-btn" style="margin-top:4px;">Save ADS Multiplier to CARBON</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <span class="card-title">All-Games Quick Reference Table</span>
          <span style="font-size:12px;color:var(--text-secondary);margin-left:10px;" id="conv-table-sub">
            Equivalent sensitivities at <strong class="mono text-cyan">${m.cm360.toFixed(2)} cm/360°</strong> and <strong class="mono">${m.safeDstDpi} DPI</strong> · Click any row to select as Target Game
          </span>
        </div>
        <span class="badge">${GAME_PRESETS.length} GAMES</span>
      </div>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>Game Title</th>
              <th>Equivalent Sens</th>
              <th>eDPI</th>
              <th>Default FOV</th>
              <th>Recommended Range</th>
            </tr>
          </thead>
          <tbody id="conv-all-games-body">
            ${buildAllGamesRowsHtml(m.cm360, m.safeDstDpi, m.dstGame.id)}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const refreshOutputs = () => {
    const next = computeConverterMetrics();
    const setText = (sel: string, val: string) => {
      const el = container.querySelector(sel);
      if (el) el.textContent = val;
    };

    setText('#conv-kpi-target-label', `Target Sens (${next.dstGame.shortName})`);
    setText(
      '#conv-kpi-target-sens',
      `${formatSens(next.targetSens, next.dstGame.sensDecimals)}${next.dstGame.id === 'carbon' ? ' cm' : ''}`
    );
    setText('#conv-kpi-target-sub', `${next.dstGame.name} @ ${next.safeDstDpi} DPI`);
    setText('#conv-kpi-cm360', next.cm360.toFixed(2));
    setText('#conv-kpi-in360', `${next.in360.toFixed(2)}"`);
    setText('#conv-kpi-edpi', next.targetEdpi !== null ? next.targetEdpi.toLocaleString() : '—');
    setText(
      '#conv-kpi-edpi-sub',
      next.dstGame.id === 'carbon'
        ? 'Native physical cm/360'
        : `${next.dstGame.shortName} sens × ${next.safeDstDpi} DPI`
    );
    setText('#conv-kpi-degmm', `${next.degPerMm.toFixed(3)}°`);

    setText('#conv-src-yaw', `yaw ${next.srcGame.yawDegPerCount}°`);
    setText('#conv-dst-yaw', `yaw ${next.dstGame.yawDegPerCount}°`);
    setText(
      '#conv-src-sens-label',
      next.srcGame.id === 'carbon' ? 'Source cm/360' : 'Source In-Game Sensitivity'
    );
    setText('#conv-sync-fov-btn', `Load ${next.dstGame.shortName} FOV`);

    const dstOut = container.querySelector<HTMLInputElement>('#conv-dst-output');
    if (dstOut) dstOut.value = formatSens(next.targetSens, next.dstGame.sensDecimals);

    setText('#conv-ads-mult', next.adsMultiplier.toFixed(4));
    setText('#conv-ads-cm360', `${next.adsCm360.toFixed(2)} cm`);
    setText(
      '#conv-ads-zoom',
      `${(Math.max(20, converterState.hipFov || 103) / Math.max(5, converterState.adsFov || 60)).toFixed(2)}×`
    );
    const activeMdh = MDH_METHODS.find((x) => Math.abs(x.coeff - converterState.mdhCoeff) < 0.01);
    setText('#conv-ads-method-desc', activeMdh?.desc ?? '');

    const tableSub = container.querySelector('#conv-table-sub');
    if (tableSub) {
      tableSub.innerHTML = `Equivalent sensitivities at <strong class="mono text-cyan">${next.cm360.toFixed(2)} cm/360°</strong> and <strong class="mono">${next.safeDstDpi} DPI</strong> · Click any row to select as Target Game`;
    }

    const tbody = container.querySelector('#conv-all-games-body');
    if (tbody) {
      tbody.innerHTML = buildAllGamesRowsHtml(next.cm360, next.safeDstDpi, next.dstGame.id);
      bindTableRowClicks();
    }
  };

  const bindTableRowClicks = () => {
    container.querySelectorAll<HTMLTableRowElement>('[data-ref-game]').forEach((row) => {
      row.addEventListener('click', () => {
        const gid = row.dataset.refGame;
        if (!gid) return;
        converterState.dstGameId = gid;
        const dstSelect = container.querySelector<HTMLSelectElement>('#conv-dst-game');
        if (dstSelect) dstSelect.value = gid;
        audioEngine.playUiClick(store.getState().settings.audio);
        refreshOutputs();
      });
    });
  };

  bindTableRowClicks();

  container.querySelector('#conv-src-game')?.addEventListener('change', (e) => {
    const newGameId = (e.target as HTMLSelectElement).value;
    // Keep physical cm/360 continuous when changing source game? Or preserve typed sensitivity.
    // Standard converter preserves the typed sensitivity value and recalculates cm/360.
    converterState.srcGameId = newGameId;
    audioEngine.playUiClick(store.getState().settings.audio);
    refreshOutputs();
  });

  container.querySelector('#conv-src-sens')?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    if (Number.isFinite(val) && val > 0) {
      converterState.srcSens = val;
      refreshOutputs();
    }
  });

  container.querySelector('#conv-src-dpi')?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    if (Number.isFinite(val) && val >= 50) {
      converterState.srcDpi = val;
      refreshOutputs();
    }
  });

  container.querySelector('#conv-dst-game')?.addEventListener('change', (e) => {
    converterState.dstGameId = (e.target as HTMLSelectElement).value;
    audioEngine.playUiClick(store.getState().settings.audio);
    refreshOutputs();
  });

  container.querySelector('#conv-dst-dpi')?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    if (Number.isFinite(val) && val >= 50) {
      converterState.dstDpi = val;
      refreshOutputs();
    }
  });

  const handleSwap = () => {
    const cur = computeConverterMetrics();
    const prevSrcGame = converterState.srcGameId;
    const prevSrcDpi = converterState.srcDpi;
    converterState.srcGameId = converterState.dstGameId;
    converterState.srcDpi = converterState.dstDpi;
    converterState.srcSens = cur.targetSens;
    converterState.dstGameId = prevSrcGame;
    converterState.dstDpi = prevSrcDpi;
    audioEngine.playUiClick(store.getState().settings.audio);
    renderConverterView(container, actions);
  };

  container.querySelector('#conv-swap-btn')?.addEventListener('click', handleSwap);
  container.querySelector('#conv-swap-inline')?.addEventListener('click', handleSwap);

  const handleApplyToTrainer = () => {
    const cur = computeConverterMetrics();
    store.updateSettings({
      cm360: cur.cm360,
      dpi: cur.safeDstDpi,
      activeGameId: cur.dstGame.id,
    });
    converterState.lastSettingsSig = `${cur.dstGame.id}|${cur.safeDstDpi}|${cur.cm360}`;
    audioEngine.playUiClick(store.getState().settings.audio);
    actions.notify(
      `Applied ${cur.cm360.toFixed(2)} cm/360° (${formatSens(cur.targetSens, cur.dstGame.sensDecimals)} ${cur.dstGame.shortName} @ ${cur.safeDstDpi} DPI) to CARBON Trainer.`
    );
  };

  container.querySelector('#conv-apply-btn')?.addEventListener('click', handleApplyToTrainer);
  container.querySelector('#conv-apply-inline')?.addEventListener('click', handleApplyToTrainer);

  container.querySelector('#conv-copy-btn')?.addEventListener('click', () => {
    const cur = computeConverterMetrics();
    const text = formatSens(cur.targetSens, cur.dstGame.sensDecimals);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    audioEngine.playUiClick(store.getState().settings.audio);
    actions.notify(`Copied ${cur.dstGame.shortName} sensitivity (${text}) to clipboard.`);
  });

  container.querySelector('#conv-hip-fov')?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    if (Number.isFinite(val) && val >= 20 && val <= 160) {
      converterState.hipFov = val;
      refreshOutputs();
    }
  });

  container.querySelector('#conv-ads-fov')?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    if (Number.isFinite(val) && val >= 5 && val <= 160) {
      converterState.adsFov = val;
      refreshOutputs();
    }
  });

  container.querySelectorAll<HTMLButtonElement>('[data-mdh-coeff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const coeff = parseFloat(btn.dataset.mdhCoeff || '0');
      converterState.mdhCoeff = Number.isFinite(coeff) ? coeff : 0;
      container.querySelectorAll<HTMLButtonElement>('[data-mdh-coeff]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      audioEngine.playUiClick(store.getState().settings.audio);
      refreshOutputs();
    });
  });

  container.querySelector('#conv-sync-fov-btn')?.addEventListener('click', () => {
    const dst = getGameById(converterState.dstGameId);
    converterState.hipFov = dst.defaultFov;
    converterState.adsFov = dst.defaultAdsFov;
    const hipEl = container.querySelector<HTMLInputElement>('#conv-hip-fov');
    const adsEl = container.querySelector<HTMLInputElement>('#conv-ads-fov');
    if (hipEl) hipEl.value = String(dst.defaultFov);
    if (adsEl) adsEl.value = String(dst.defaultAdsFov);
    audioEngine.playUiClick(store.getState().settings.audio);
    refreshOutputs();
  });

  container.querySelector('#conv-save-ads-btn')?.addEventListener('click', () => {
    const cur = computeConverterMetrics();
    store.updateSettings({ adsMultiplier: cur.adsMultiplier });
    audioEngine.playUiClick(store.getState().settings.audio);
    actions.notify(`Saved ADS multiplier (${cur.adsMultiplier.toFixed(4)}) to CARBON settings.`);
  });
}

/**
 * Matches ArenaEngine.drawCrosshair exact true-1px top-left center pixel offset for odd thicknesses.
 */
function drawPreviewCrosshair(
  canvas: HTMLCanvasElement,
  bgColor: string,
  gridStroke: string,
  labelColor: string,
  labelText: string,
  ch: CrosshairConfig
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.max(180, Math.floor(rect.width || 240));
  const cssH = Math.max(140, Math.floor(rect.height || 170));
  const w = Math.floor(cssW * dpr);
  const h = Math.floor(cssH * dpr);

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  // Background fill
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid lines
  ctx.strokeStyle = gridStroke;
  ctx.lineWidth = 1;
  const step = Math.round(24 * dpr);
  ctx.beginPath();
  for (let x = step; x < w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();

  // Corner surface label
  ctx.save();
  ctx.fillStyle = labelColor;
  ctx.font = `600 ${Math.round(10 * dpr)}px 'JetBrains Mono', ui-monospace, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(labelText, Math.round(10 * dpr), Math.round(9 * dpr));
  ctx.restore();

  // Exact ArenaEngine.drawCrosshair logic
  const thick = Math.max(1, Math.round(ch.thickness));
  const oddOffset = thick % 2 === 1 ? -0.5 : 0;
  const cx = Math.floor(w * 0.5) + oddOffset;
  const cy = Math.floor(h * 0.5) + oddOffset;
  const len = ch.length * dpr;
  const off = ch.offset * dpr;
  const t = thick * (thick === 1 ? 1 : dpr * 0.75);

  ctx.save();
  ctx.globalAlpha = ch.opacity;

  const drawRect = (x: number, y: number, rw: number, rh: number) => {
    if (ch.outline) {
      ctx.fillStyle = `rgba(0, 0, 0, ${ch.outlineOpacity})`;
      ctx.fillRect(Math.round(x - 1), Math.round(y - 1), Math.round(rw + 2), Math.round(rh + 2));
    }
    ctx.fillStyle = ch.color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
  };

  if (len > 0) {
    // Left, Right, Bottom
    drawRect(cx - off - len, cy - t * 0.5, len, t);
    drawRect(cx + off, cy - t * 0.5, len, t);
    drawRect(cx - t * 0.5, cy + off, t, len);
    // Top (omitted when T-shape enabled)
    if (!ch.tShape) {
      drawRect(cx - t * 0.5, cy - off - len, t, len);
    }
  }

  if (ch.centerDot) {
    const ds = Math.max(1, Math.round(ch.dotSize));
    const dOff = ds % 2 === 1 ? -0.5 : 0;
    const dcx = Math.floor(w * 0.5) + dOff;
    const dcy = Math.floor(h * 0.5) + dOff;
    drawRect(dcx - ds * 0.5, dcy - ds * 0.5, ds, ds);
  }

  ctx.restore();
}

export function renderOptionsView(
  container: HTMLElement,
  actions: { notify: (msg: string) => void }
): void {
  const state = store.getState();
  const { crosshair: ch, visual: vis, audio: aud } = state.settings;
  const liveCrosshair: CrosshairConfig = { ...ch };
  const liveAudio = { ...aud };
  const vFovDeg = computeVerticalFovDeg(vis.fov, vis.fovType);

  let resetArmed = false;
  let resetTimer: number | null = null;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Options &amp; Calibration Lab</h1>
        <p class="page-subtitle">True 1px crosshair geometry, simulated stretched aspect ratios, procedural Web Audio synthesis, and portable JSON profiles.</p>
      </div>
      <div class="row">
        <span class="badge badge-cyan mono">FOV ${vis.fov.toFixed(1)}° · ${vis.stretchedAspect}</span>
        <span class="badge mono">${state.runs.length} RUNS · ${state.profiles.length} PROFILES</span>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px;align-items:start;">
      <!-- 1. Valorant-Style Crosshair Editor -->
      <div class="card stack-md">
        <div class="card-header" style="margin-bottom:0;">
          <span class="card-title">Crosshair Editor</span>
          <span class="badge ${ch.thickness % 2 === 1 ? 'badge-green' : ''}" id="opt-ch-offset-badge">
            ${ch.thickness % 2 === 1 ? '1PX TOP-LEFT OFFSET' : 'EVEN CENTERED'}
          </span>
        </div>

        <div class="crosshair-preview-box">
          <canvas id="opt-ch-canvas-dark" aria-label="Dark arena crosshair preview"></canvas>
          <canvas id="opt-ch-canvas-bright" aria-label="Bright background crosshair preview"></canvas>
        </div>

        <div class="field">
          <label>One-Click Presets</label>
          <div class="chip-bar">
            ${CROSSHAIR_PRESETS.map(
              (p) => `<button type="button" class="chip" data-ch-preset="${p.id}">${p.label}</button>`
            ).join('')}
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label for="opt-ch-color">
              <span>Crosshair Color</span>
              <span class="mono" id="opt-ch-color-val">${ch.color.toUpperCase()}</span>
            </label>
            <div class="row" style="gap:8px;">
              <input type="color" id="opt-ch-color" value="${ch.color}" style="width:44px;height:34px;border:1px solid var(--border-subtle);border-radius:6px;background:transparent;cursor:pointer;padding:2px;" />
              <div class="chip-bar" style="gap:4px;">
                ${['#00FF9C', '#00D1FF', '#FFFFFF', '#F5A623', '#FF3B5C'].map(
                  (hex) =>
                    `<button type="button" data-ch-swatch="${hex}" title="${hex}" style="width:22px;height:22px;border-radius:4px;border:1px solid var(--border-strong);background:${hex};cursor:pointer;"></button>`
                ).join('')}
              </div>
            </div>
          </div>

          <div class="field">
            <label for="opt-ch-opacity">
              <span>Opacity</span>
              <span class="mono" id="opt-ch-opacity-val">${Math.round(ch.opacity * 100)}%</span>
            </label>
            <input type="range" id="opt-ch-opacity" min="0.1" max="1" step="0.05" value="${ch.opacity}" />
          </div>
        </div>

        <div class="grid-3">
          <div class="field">
            <label for="opt-ch-length">
              <span>Length</span>
              <span class="mono" id="opt-ch-length-val">${ch.length}px</span>
            </label>
            <input type="range" id="opt-ch-length" min="0" max="20" step="1" value="${ch.length}" />
          </div>

          <div class="field">
            <label for="opt-ch-thickness">
              <span>Thickness</span>
              <span class="mono" id="opt-ch-thickness-val">${ch.thickness}px</span>
            </label>
            <input type="range" id="opt-ch-thickness" min="1" max="6" step="1" value="${ch.thickness}" />
          </div>

          <div class="field">
            <label for="opt-ch-offset">
              <span>Center Offset</span>
              <span class="mono" id="opt-ch-offset-val">${ch.offset}px</span>
            </label>
            <input type="range" id="opt-ch-offset" min="0" max="16" step="1" value="${ch.offset}" />
          </div>
        </div>

        <div class="grid-2">
          <div class="stack-sm" style="padding:10px 12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;">
            <label class="row-between" style="cursor:pointer;font-size:12.5px;font-weight:600;">
              <span>Center Dot</span>
              <input type="checkbox" id="opt-ch-dot" ${ch.centerDot ? 'checked' : ''} />
            </label>
            <div class="field">
              <label for="opt-ch-dotsize">
                <span>Dot Size</span>
                <span class="mono" id="opt-ch-dotsize-val">${ch.dotSize}px</span>
              </label>
              <input type="range" id="opt-ch-dotsize" min="1" max="6" step="1" value="${ch.dotSize}" ${ch.centerDot ? '' : 'disabled'} />
            </div>
          </div>

          <div class="stack-sm" style="padding:10px 12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;">
            <label class="row-between" style="cursor:pointer;font-size:12.5px;font-weight:600;">
              <span>Pixel Outline</span>
              <input type="checkbox" id="opt-ch-outline" ${ch.outline ? 'checked' : ''} />
            </label>
            <div class="field">
              <label for="opt-ch-outline-op">
                <span>Outline Opacity</span>
                <span class="mono" id="opt-ch-outline-op-val">${Math.round(ch.outlineOpacity * 100)}%</span>
              </label>
              <input type="range" id="opt-ch-outline-op" min="0.1" max="1" step="0.05" value="${ch.outlineOpacity}" ${ch.outline ? '' : 'disabled'} />
            </div>
          </div>
        </div>

        <label class="row-between" style="padding:10px 12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:600;">
          <span>T-Shape Reticle <span style="font-weight:400;color:var(--text-secondary);">— removes top bar for unobstructed headshot clarity</span></span>
          <input type="checkbox" id="opt-ch-tshape" ${ch.tShape ? 'checked' : ''} />
        </label>
      </div>

      <!-- 2. Visuals & Simulated Stretched Resolution -->
      <div class="card stack-md">
        <div class="card-header" style="margin-bottom:0;">
          <span class="card-title">Visuals &amp; Simulated Stretched Resolution</span>
          <span class="badge mono" id="opt-vfov-badge">vFOV ${vFovDeg.toFixed(1)}°</span>
        </div>

        <div class="grid-2">
          <div class="field">
            <label for="opt-vis-fov">
              <span>Field of View (Decimal)</span>
              <span class="mono text-muted">60–140°</span>
            </label>
            <input type="number" class="input mono" id="opt-vis-fov" min="60" max="140" step="0.1" value="${vis.fov}" />
          </div>

          <div class="field">
            <label for="opt-vis-fovtype">FOV Scaling Standard</label>
            <select class="select" id="opt-vis-fovtype">
              ${FOV_TYPE_OPTIONS.map(
                (opt) => `<option value="${opt.value}" ${opt.value === vis.fovType ? 'selected' : ''}>${opt.label}</option>`
              ).join('')}
            </select>
          </div>
        </div>

        <div class="field">
          <label for="opt-vis-aspect">Simulated Stretched Resolution</label>
          <select class="select" id="opt-vis-aspect">
            ${STRETCHED_ASPECT_OPTIONS.map(
              (opt) => `<option value="${opt.value}" ${opt.value === vis.stretchedAspect ? 'selected' : ''}>${opt.label} — ${opt.ratioNote}</option>`
            ).join('')}
          </select>
        </div>

        <div class="notice notice-info">
          <span class="mono text-cyan" style="font-weight:700;">STRETCH</span>
          <span>
            Simulated stretched aspect horizontally widens the 3D arena camera and target silhouettes while keeping menus, HUD telemetry, and your 1px crosshair crisp and unstretched.
          </span>
        </div>

        <div class="field">
          <label>Arena Theme Presets</label>
          <div class="chip-bar">
            ${ARENA_THEME_PRESETS.map(
              (t) => `<button type="button" class="chip" data-arena-theme="${t.id}">${t.label}</button>`
            ).join('')}
          </div>
        </div>

        <div class="grid-4">
          <div class="field">
            <label for="opt-vis-wall">Wall</label>
            <input type="color" id="opt-vis-wall" value="${vis.wallColor}" style="width:100%;height:34px;border:1px solid var(--border-subtle);border-radius:6px;background:transparent;cursor:pointer;padding:2px;" />
          </div>
          <div class="field">
            <label for="opt-vis-bg">Background</label>
            <input type="color" id="opt-vis-bg" value="${vis.arenaBg}" style="width:100%;height:34px;border:1px solid var(--border-subtle);border-radius:6px;background:transparent;cursor:pointer;padding:2px;" />
          </div>
          <div class="field">
            <label for="opt-vis-target">Target</label>
            <input type="color" id="opt-vis-target" value="${vis.targetColor}" style="width:100%;height:34px;border:1px solid var(--border-subtle);border-radius:6px;background:transparent;cursor:pointer;padding:2px;" />
          </div>
          <div class="field">
            <label for="opt-vis-hit">Hit-Flash</label>
            <input type="color" id="opt-vis-hit" value="${vis.targetHitColor}" style="width:100%;height:34px;border:1px solid var(--border-subtle);border-radius:6px;background:transparent;cursor:pointer;padding:2px;" />
          </div>
        </div>

        <div class="stack-sm" style="padding:12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;">
          <label class="row-between" style="cursor:pointer;font-size:12.5px;font-weight:600;">
            <span>Sensitivity Randomizer <span style="font-weight:400;color:var(--text-secondary);">— smooth wave drift for motor adaptation</span></span>
            <input type="checkbox" id="opt-vis-rand-en" ${vis.sensRandomizerEnabled ? 'checked' : ''} />
          </label>
          <div class="field">
            <label for="opt-vis-rand-pct">
              <span>Drift Amplitude</span>
              <span class="mono text-orange" id="opt-vis-rand-val">±${vis.sensRandomizerPct}%</span>
            </label>
            <input type="range" id="opt-vis-rand-pct" min="0" max="30" step="1" value="${vis.sensRandomizerPct}" />
          </div>
        </div>
      </div>
    </div>

    <div class="grid-2" style="align-items:start;">
      <!-- 3. Procedural Web Audio -->
      <div class="card stack-md">
        <div class="card-header" style="margin-bottom:0;">
          <span class="card-title">Procedural Web Audio</span>
          <span class="badge badge-orange">ZERO-LATENCY SYNTH</span>
        </div>

        <div class="field">
          <label for="opt-aud-vol">
            <span>Master Volume</span>
            <span class="mono" id="opt-aud-vol-val">${Math.round(aud.masterVolume * 100)}%</span>
          </label>
          <input type="range" id="opt-aud-vol" min="0" max="1" step="0.01" value="${aud.masterVolume}" />
        </div>

        <div class="row" style="align-items:flex-end;">
          <div class="field" style="flex:1;min-width:190px;">
            <label for="opt-aud-hit">Hit Sound Profile</label>
            <select class="select" id="opt-aud-hit">
              ${HIT_SOUND_OPTIONS.map(
                (s) => `<option value="${s.value}" ${s.value === aud.hitSound ? 'selected' : ''}>${s.label} — ${s.desc}</option>`
              ).join('')}
            </select>
          </div>
          <button type="button" class="btn btn-cyan" id="opt-aud-test-hit">Test Hit Sound</button>
          <button type="button" class="btn" id="opt-aud-test-kill" title="Preview hit + kill chime">Test Kill</button>
        </div>

        <div class="grid-2">
          <label class="row-between" style="padding:10px 12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:600;">
            <span>Kill Chime</span>
            <input type="checkbox" id="opt-aud-killchime" ${aud.killChime ? 'checked' : ''} />
          </label>

          <label class="row-between" style="padding:10px 12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:600;">
            <span>Hit Sound Pitch-Ramp</span>
            <input type="checkbox" id="opt-aud-pitchramp" ${aud.pitchRamp ? 'checked' : ''} />
          </label>
        </div>

        <div class="stack-sm" style="padding:12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;">
          <div class="row-between">
            <label class="row" style="cursor:pointer;font-size:12.5px;font-weight:600;">
              <input type="checkbox" id="opt-aud-metro-en" ${aud.metronomeEnabled ? 'checked' : ''} />
              <span>Tempo Metronome</span>
            </label>
            <div class="row">
              <span class="mono text-cyan" id="opt-aud-bpm-val" style="font-size:12.5px;font-weight:700;">${aud.metronomeBpm} BPM</span>
              <button type="button" class="btn btn-sm" id="opt-aud-test-beat">Test Beat</button>
            </div>
          </div>
          <input type="range" id="opt-aud-bpm" min="60" max="220" step="1" value="${aud.metronomeBpm}" />
        </div>

        <label class="row-between" style="padding:10px 12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:600;">
          <span>UI Click SFX <span style="font-weight:400;color:var(--text-secondary);">— tactile feedback on controls</span></span>
          <input type="checkbox" id="opt-aud-uisfx" ${aud.uiSfx ? 'checked' : ''} />
        </label>
      </div>

      <!-- 4. Data & Profile Portability -->
      <div class="card stack-md">
        <div class="card-header" style="margin-bottom:0;">
          <span class="card-title">Data &amp; Profile Portability</span>
          <span class="badge">LOCAL JSON BACKUP</span>
        </div>

        <p style="font-size:12.5px;color:var(--text-secondary);line-height:1.5;">
          All CARBON Sensitivity Finder profiles, replay telemetry runs, custom scenarios, and visual/audio configurations are stored locally in your browser. Export a snapshot to back up or transfer between rigs.
        </p>

        <div class="grid-2">
          <button type="button" class="btn btn-cyan" id="opt-data-export">↓ Export Profile JSON</button>
          <label class="btn" for="opt-data-import" style="cursor:pointer;">
            ↑ Import Profile JSON
            <input type="file" id="opt-data-import" accept=".json,application/json" style="display:none;" />
          </label>
        </div>

        <div class="notice notice-warn">
          <span class="mono text-amber" style="font-weight:700;">DATA</span>
          <span>
            Clearing demo data removes pre-seeded sample runs while preserving your custom runs, profiles, and settings. Factory Reset restores all defaults and sample telemetry.
          </span>
        </div>

        <div class="row-between" style="padding-top:4px;">
          <button type="button" class="btn" id="opt-data-clear-demo" ${state.hasDemoData ? '' : 'title="Demo data already cleared"'}>
            ${state.hasDemoData ? 'Clear Demo Data' : 'Demo Data Cleared'}
          </button>
          <button type="button" class="btn btn-danger" id="opt-data-reset">Factory Reset</button>
        </div>
      </div>
    </div>
  `;

  // --- Crosshair live dual-canvas rendering ---
  const darkCanvas = container.querySelector<HTMLCanvasElement>('#opt-ch-canvas-dark');
  const brightCanvas = container.querySelector<HTMLCanvasElement>('#opt-ch-canvas-bright');

  const redrawCrosshairPreviews = () => {
    if (darkCanvas) {
      drawPreviewCrosshair(
        darkCanvas,
        '#0B0E14',
        'rgba(130, 152, 188, 0.08)',
        'rgba(154, 167, 186, 0.72)',
        'DARK ARENA · #0B0E14',
        liveCrosshair
      );
    }
    if (brightCanvas) {
      drawPreviewCrosshair(
        brightCanvas,
        '#CBD5E1',
        'rgba(15, 23, 42, 0.08)',
        'rgba(15, 23, 42, 0.72)',
        'BRIGHT SURFACE · #CBD5E1',
        liveCrosshair
      );
    }
    const badge = container.querySelector('#opt-ch-offset-badge');
    if (badge) {
      const isOdd = Math.round(liveCrosshair.thickness) % 2 === 1;
      badge.textContent = isOdd ? '1PX TOP-LEFT OFFSET' : 'EVEN CENTERED';
      badge.className = `badge ${isOdd ? 'badge-green' : ''}`;
    }
  };

  // Render immediately and once after layout paint so bounding rect is accurate
  redrawCrosshairPreviews();
  requestAnimationFrame(redrawCrosshairPreviews);

  // Crosshair presets
  container.querySelectorAll<HTMLButtonElement>('[data-ch-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = CROSSHAIR_PRESETS.find((p) => p.id === btn.dataset.chPreset);
      if (!preset) return;
      store.updateCrosshair({ ...preset.config });
      audioEngine.playUiClick(store.getState().settings.audio);
      actions.notify(`Applied crosshair preset: ${preset.label}.`);
    });
  });

  // Crosshair color picker & swatches
  const chColorInput = container.querySelector<HTMLInputElement>('#opt-ch-color');
  chColorInput?.addEventListener('input', () => {
    liveCrosshair.color = chColorInput.value;
    const valEl = container.querySelector('#opt-ch-color-val');
    if (valEl) valEl.textContent = chColorInput.value.toUpperCase();
    redrawCrosshairPreviews();
  });
  chColorInput?.addEventListener('change', () => {
    store.updateCrosshair({ color: chColorInput.value });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-ch-swatch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hex = btn.dataset.chSwatch;
      if (!hex) return;
      store.updateCrosshair({ color: hex });
      audioEngine.playUiClick(store.getState().settings.audio);
    });
  });

  // Crosshair sliders (live preview on input, persist on change so drag never drops)
  const bindCrosshairRange = (
    id: string,
    valId: string,
    key: 'opacity' | 'length' | 'thickness' | 'offset' | 'dotSize' | 'outlineOpacity',
    formatter: (n: number) => string
  ) => {
    const el = container.querySelector<HTMLInputElement>(id);
    if (!el) return;
    el.addEventListener('input', () => {
      const num = parseFloat(el.value);
      if (!Number.isFinite(num)) return;
      liveCrosshair[key] = num;
      const valEl = container.querySelector(valId);
      if (valEl) valEl.textContent = formatter(num);
      redrawCrosshairPreviews();
    });
    el.addEventListener('change', () => {
      const num = parseFloat(el.value);
      if (!Number.isFinite(num)) return;
      store.updateCrosshair({ [key]: num });
    });
  };

  bindCrosshairRange('#opt-ch-opacity', '#opt-ch-opacity-val', 'opacity', (n) => `${Math.round(n * 100)}%`);
  bindCrosshairRange('#opt-ch-length', '#opt-ch-length-val', 'length', (n) => `${n}px`);
  bindCrosshairRange('#opt-ch-thickness', '#opt-ch-thickness-val', 'thickness', (n) => `${n}px`);
  bindCrosshairRange('#opt-ch-offset', '#opt-ch-offset-val', 'offset', (n) => `${n}px`);
  bindCrosshairRange('#opt-ch-dotsize', '#opt-ch-dotsize-val', 'dotSize', (n) => `${n}px`);
  bindCrosshairRange('#opt-ch-outline-op', '#opt-ch-outline-op-val', 'outlineOpacity', (n) => `${Math.round(n * 100)}%`);

  container.querySelector<HTMLInputElement>('#opt-ch-dot')?.addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    store.updateCrosshair({ centerDot: checked });
    audioEngine.playUiClick(store.getState().settings.audio);
  });

  container.querySelector<HTMLInputElement>('#opt-ch-outline')?.addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    store.updateCrosshair({ outline: checked });
    audioEngine.playUiClick(store.getState().settings.audio);
  });

  container.querySelector<HTMLInputElement>('#opt-ch-tshape')?.addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    store.updateCrosshair({ tShape: checked });
    audioEngine.playUiClick(store.getState().settings.audio);
  });

  // --- Visuals & Simulated Stretched Resolution ---
  const fovInput = container.querySelector<HTMLInputElement>('#opt-vis-fov');
  fovInput?.addEventListener('input', () => {
    const val = parseFloat(fovInput.value);
    if (Number.isFinite(val)) {
      const clamped = Math.max(60, Math.min(140, val));
      const vfov = computeVerticalFovDeg(clamped, store.getState().settings.visual.fovType);
      const badge = container.querySelector('#opt-vfov-badge');
      if (badge) badge.textContent = `vFOV ${vfov.toFixed(1)}°`;
    }
  });
  fovInput?.addEventListener('change', () => {
    const raw = parseFloat(fovInput.value);
    const clamped = Number.isFinite(raw) ? Math.max(60, Math.min(140, Number(raw.toFixed(1)))) : 103.0;
    store.updateVisual({ fov: clamped });
  });

  container.querySelector<HTMLSelectElement>('#opt-vis-fovtype')?.addEventListener('change', (e) => {
    const fovType = (e.target as HTMLSelectElement).value as FovType;
    store.updateVisual({ fovType });
    audioEngine.playUiClick(store.getState().settings.audio);
  });

  container.querySelector<HTMLSelectElement>('#opt-vis-aspect')?.addEventListener('change', (e) => {
    const stretchedAspect = (e.target as HTMLSelectElement).value as StretchedAspect;
    store.updateVisual({ stretchedAspect });
    audioEngine.playUiClick(store.getState().settings.audio);
    actions.notify(`Simulated arena aspect ratio set to ${stretchedAspect}.`);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-arena-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const theme = ARENA_THEME_PRESETS.find((t) => t.id === btn.dataset.arenaTheme);
      if (!theme) return;
      store.updateVisual({ ...theme.patch });
      audioEngine.playUiClick(store.getState().settings.audio);
      actions.notify(`Applied arena theme: ${theme.label}.`);
    });
  });

  const bindVisualColor = (id: string, key: 'wallColor' | 'arenaBg' | 'targetColor' | 'targetHitColor') => {
    const el = container.querySelector<HTMLInputElement>(id);
    el?.addEventListener('change', () => {
      store.updateVisual({ [key]: el.value });
    });
  };
  bindVisualColor('#opt-vis-wall', 'wallColor');
  bindVisualColor('#opt-vis-bg', 'arenaBg');
  bindVisualColor('#opt-vis-target', 'targetColor');
  bindVisualColor('#opt-vis-hit', 'targetHitColor');

  container.querySelector<HTMLInputElement>('#opt-vis-rand-en')?.addEventListener('change', (e) => {
    const enabled = (e.target as HTMLInputElement).checked;
    store.updateVisual({ sensRandomizerEnabled: enabled });
    audioEngine.playUiClick(store.getState().settings.audio);
  });

  const randSlider = container.querySelector<HTMLInputElement>('#opt-vis-rand-pct');
  randSlider?.addEventListener('input', () => {
    const val = parseInt(randSlider.value, 10);
    const label = container.querySelector('#opt-vis-rand-val');
    if (label && Number.isFinite(val)) label.textContent = `±${val}%`;
  });
  randSlider?.addEventListener('change', () => {
    const val = parseInt(randSlider.value, 10);
    if (Number.isFinite(val)) {
      store.updateVisual({ sensRandomizerPct: Math.max(0, Math.min(30, val)) });
    }
  });

  // --- Procedural Web Audio ---
  const volSlider = container.querySelector<HTMLInputElement>('#opt-aud-vol');
  volSlider?.addEventListener('input', () => {
    const val = parseFloat(volSlider.value);
    if (Number.isFinite(val)) {
      liveAudio.masterVolume = val;
      const lbl = container.querySelector('#opt-aud-vol-val');
      if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
    }
  });
  volSlider?.addEventListener('change', () => {
    const val = parseFloat(volSlider.value);
    if (Number.isFinite(val)) {
      store.updateAudio({ masterVolume: Math.max(0, Math.min(1, val)) });
    }
  });

  container.querySelector<HTMLSelectElement>('#opt-aud-hit')?.addEventListener('change', (e) => {
    const hitSound = (e.target as HTMLSelectElement).value as HitSoundType;
    liveAudio.hitSound = hitSound;
    store.updateAudio({ hitSound });
    audioEngine.resetStreak();
    audioEngine.playHit(liveAudio, false);
  });

  container.querySelector('#opt-aud-test-hit')?.addEventListener('click', () => {
    audioEngine.playHit(liveAudio, false);
  });

  container.querySelector('#opt-aud-test-kill')?.addEventListener('click', () => {
    audioEngine.playHit(liveAudio, true);
  });

  container.querySelector<HTMLInputElement>('#opt-aud-killchime')?.addEventListener('change', (e) => {
    const killChime = (e.target as HTMLInputElement).checked;
    liveAudio.killChime = killChime;
    store.updateAudio({ killChime });
    audioEngine.playUiClick(liveAudio);
  });

  container.querySelector<HTMLInputElement>('#opt-aud-pitchramp')?.addEventListener('change', (e) => {
    const pitchRamp = (e.target as HTMLInputElement).checked;
    liveAudio.pitchRamp = pitchRamp;
    audioEngine.resetStreak();
    store.updateAudio({ pitchRamp });
    audioEngine.playUiClick(liveAudio);
  });

  container.querySelector<HTMLInputElement>('#opt-aud-metro-en')?.addEventListener('change', (e) => {
    const metronomeEnabled = (e.target as HTMLInputElement).checked;
    liveAudio.metronomeEnabled = metronomeEnabled;
    store.updateAudio({ metronomeEnabled });
    audioEngine.playUiClick(liveAudio);
  });

  const bpmSlider = container.querySelector<HTMLInputElement>('#opt-aud-bpm');
  bpmSlider?.addEventListener('input', () => {
    const bpm = parseInt(bpmSlider.value, 10);
    if (Number.isFinite(bpm)) {
      liveAudio.metronomeBpm = bpm;
      const lbl = container.querySelector('#opt-aud-bpm-val');
      if (lbl) lbl.textContent = `${bpm} BPM`;
    }
  });
  bpmSlider?.addEventListener('change', () => {
    const bpm = parseInt(bpmSlider.value, 10);
    if (Number.isFinite(bpm)) {
      store.updateAudio({ metronomeBpm: Math.max(60, Math.min(220, bpm)) });
    }
  });

  container.querySelector('#opt-aud-test-beat')?.addEventListener('click', () => {
    audioEngine.playMetronome(liveAudio, true);
  });

  container.querySelector<HTMLInputElement>('#opt-aud-uisfx')?.addEventListener('change', (e) => {
    const uiSfx = (e.target as HTMLInputElement).checked;
    liveAudio.uiSfx = uiSfx;
    store.updateAudio({ uiSfx });
    if (uiSfx) audioEngine.playUiClick(liveAudio);
  });

  // --- Data & Profile Portability ---
  container.querySelector('#opt-data-export')?.addEventListener('click', () => {
    const json = store.exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `carbon-profile-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    audioEngine.playUiClick(store.getState().settings.audio);
    actions.notify('Exported CARBON profile backup JSON.');
  });

  const importInput = container.querySelector<HTMLInputElement>('#opt-data-import');
  importInput?.addEventListener('change', () => {
    const file = importInput.files?.[0];
    if (!file) return;
    file
      .text()
      .then((text) => {
        const ok = store.importJson(text);
        if (ok) {
          audioEngine.playUiClick(store.getState().settings.audio);
          actions.notify(`Imported profile snapshot from ${file.name}.`);
        } else {
          actions.notify('Import failed: invalid CARBON profile JSON format.');
        }
      })
      .catch(() => {
        actions.notify('Import failed: could not read selected file.');
      });
    importInput.value = '';
  });

  container.querySelector('#opt-data-clear-demo')?.addEventListener('click', () => {
    if (!store.getState().hasDemoData) {
      actions.notify('Demo data has already been cleared.');
      return;
    }
    store.clearDemoData();
    audioEngine.playUiClick(store.getState().settings.audio);
    actions.notify('Cleared pre-loaded demo runs and sample calibration rounds.');
  });

  const resetBtn = container.querySelector<HTMLButtonElement>('#opt-data-reset');
  resetBtn?.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = 'Confirm Factory Reset?';
      if (resetTimer !== null) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        resetArmed = false;
        resetBtn.textContent = 'Factory Reset';
      }, 4500);
      return;
    }
    if (resetTimer !== null) window.clearTimeout(resetTimer);
    resetArmed = false;
    store.resetAll();
    actions.notify('CARBON restored to factory defaults.');
  });
}
