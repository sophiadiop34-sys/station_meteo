/**
 * AgroStat IoT Dash — script.js
 * Dashboard complet : alertes intelligentes, comparaison parcelles, logs, pagination
 */

const API = "http://localhost:5000";
let allMesures = [];
let charts = {};
let logsQueue = [];
let currentPage = 1;
const PAGE_SIZE = 10;

// ══════════════════════════════════════════
// DATETIME LIVE
// ══════════════════════════════════════════
function updateDatetime() {
  const now = new Date();
  const opts = { weekday:'short', day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' };
  document.getElementById('topbar-datetime').textContent =
    now.toLocaleDateString('fr-FR', opts);
}
setInterval(updateDatetime, 1000);
updateDatetime();

// ══════════════════════════════════════════
// TOAST
// ══════════════════════════════════════════
function toast(msg, dur = 3000) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), dur);
}

// ══════════════════════════════════════════
// LOGS BAR
// ══════════════════════════════════════════
function addLog(msg) {
  logsQueue.unshift(msg);
  if (logsQueue.length > 6) logsQueue.pop();
  document.getElementById('logs-content').textContent = logsQueue.join('\n');
}

// ══════════════════════════════════════════
// DATE FORMAT
// ══════════════════════════════════════════
function fmtDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('fr-FR', {
    day:'2-digit', month:'2-digit', year:'numeric',
    hour:'2-digit', minute:'2-digit', second:'2-digit'
  });
}

// ══════════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════════
function goTab(name, btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  btn.classList.add('active');
  if (name === 'alertes') chargerAlertes();
  if (name === 'comparaison') chargerComparaison();
}

function onParcelleChange() {
  const p = document.getElementById('sel-parcelle').value;
  document.getElementById('topbar-parcelle').textContent = p || 'Toutes les parcelles';
  filtrerTableau();
  if (p) chargerMoyennesParcelle(p);
}

// ══════════════════════════════════════════
// FETCH HELPER
// ══════════════════════════════════════════
async function api(route) {
  const r = await fetch(API + route);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ══════════════════════════════════════════
// REFRESH ALL
// ══════════════════════════════════════════
async function refreshAll() {
  toast('🔄 Actualisation en cours...');
  await init();
}

// ══════════════════════════════════════════
// INIT
// ══════════════════════════════════════════
async function init() {
  try {
    await api('/health');
    setApiStatus(true);
    addLog('container status [En ligne] Flask / MongoDB connecté');
    await Promise.all([chargerMesures(), chargerCapteurs()]);
    chargerMoyennesParcelle('Parcelle A');
  } catch (e) {
    setApiStatus(false);
    addLog('container status [ERREUR] Impossible de joindre l\'API Flask :5000');
    toast('❌ API Flask non accessible. Vérifiez Docker.');
  }
}

function setApiStatus(on) {
  const dot = document.getElementById('api-dot');
  const lbl = document.getElementById('api-label');
  const infoDot = document.getElementById('api-info-dot');
  const infoLbl = document.getElementById('api-info-label');
  const connDot = document.getElementById('conn-dot');
  if (on) {
    dot.className = 'api-dot on'; lbl.textContent = 'En ligne';
    infoDot.className = 'api-info-dot on';
    infoLbl.textContent = 'Connecté — Flask / MongoDB';
    infoLbl.style.color = '#27ae60';
    connDot.className = 'pill-dot ok';
  } else {
    dot.className = 'api-dot'; lbl.textContent = 'Hors ligne';
    infoDot.className = 'api-info-dot';
    infoLbl.textContent = 'Erreur Serveur';
    infoLbl.style.color = '#ff7675';
    connDot.className = 'pill-dot';
  }
}

// ══════════════════════════════════════════
// CAPTEURS
// ══════════════════════════════════════════
async function chargerCapteurs() {
  try {
    const caps = await api('/capteurs');
    const sel = document.getElementById('sel-capteur-evo');
    sel.innerHTML = '<option value="">Choisir un capteur...</option>';
    caps.forEach(c => {
      const o = document.createElement('option');
      o.value = c.capteur_id;
      o.textContent = `${c.capteur_id} — ${c.type} (${c.parcelle})`;
      sel.appendChild(o);
    });
  } catch {}
}

// ══════════════════════════════════════════
// MESURES PRINCIPALES
// ══════════════════════════════════════════
async function chargerMesures() {
  try {
    const mesures = await api('/mesures');
    allMesures = mesures;

    // Live sensors
    const lastTemp = mesures.find(m => m.type === 'temperature');
    const lastHum  = mesures.find(m => m.type === 'humidite');
    const lastPh   = mesures.find(m => m.type === 'ph_sol');
    document.getElementById('lsc-temp').textContent = lastTemp ? lastTemp.valeur + '°C' : '--';
    document.getElementById('lsc-hum').textContent  = lastHum  ? lastHum.valeur  + '%'  : '--';
    document.getElementById('lsc-ph').textContent   = lastPh   ? lastPh.valeur         : '--';

    // Anomalies count
    const anom = mesures.filter(m => m.type === 'humidite' && m.valeur < 30);
    document.getElementById('lsc-anom').textContent = anom.length;
    document.getElementById('badge-alertes').textContent = anom.length;

    // Mini anomalies card
    const mini = document.getElementById('mini-anomalies');
    if (!anom.length) {
      mini.innerHTML = '<div class="empty-sm">✅ Aucune anomalie détectée</div>';
    } else {
      mini.innerHTML = anom.slice(0, 4).map(m => `
        <div class="mini-anom-item">
          Humidité ${m.valeur}% - Capteur ${m.capteur_id}
          <span class="mini-anom-val">${m.valeur}%</span>
        </div>`).join('');
    }

    filtrerTableau();
    dessinerGraphiquePrincipal(mesures);

    addLog(`container status [${new Date().toLocaleTimeString('fr-FR')}] ${mesures.length} mesures — Temp: ${lastTemp ? lastTemp.valeur+'°C' : '--'}, Humid: ${lastHum ? lastHum.valeur+'%' : '--'}, pH: ${lastPh ? lastPh.valeur : '--'}`);
    document.getElementById('count-mesures').textContent = mesures.length + ' mesures';
  } catch (e) {
    toast('❌ Erreur chargement mesures: ' + e.message);
  }
}

// ══════════════════════════════════════════
// MOYENNES PARCELLE
// ══════════════════════════════════════════
async function chargerMoyennesParcelle(parcelle) {
  try {
    const data = await api('/temperature_moyenne');
    if (!data.length) return;
    const p = data.find(d => d.parcelle === parcelle) || data[0];
    document.getElementById('big-temp').textContent = p ? p.moyenne_temperature + '°C' : '--°C';

    // Liste toutes les parcelles
    document.getElementById('parcelle-temps-list').innerHTML = data.map(d => `
      <div class="ptl-row">
        <span class="ptl-name">${d.parcelle}</span>
        <span class="ptl-val">${d.moyenne_temperature}°C <span style="font-size:10px;color:#9ca3af">(${d.nb_mesures} mes.)</span></span>
      </div>`).join('');

    // Sparkline
    dessinerSparkline(data.map(d => d.moyenne_temperature));
  } catch {}
}

function dessinerSparkline(vals) {
  const ctx = document.getElementById('sparkline');
  if (charts.sparkline) charts.sparkline.destroy();
  charts.sparkline = new Chart(ctx, {
    type: 'line',
    data: {
      labels: vals.map((_, i) => i),
      datasets: [{
        data: vals,
        borderColor: '#74b9ff',
        borderWidth: 2,
        pointRadius: 3,
        tension: 0.4,
        fill: false
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { display: false }, y: { display: false } }
    }
  });
}

// ══════════════════════════════════════════
// GRAPHIQUE PRINCIPAL
// ══════════════════════════════════════════
function dessinerGraphiquePrincipal(mesures) {
  const ctx = document.getElementById('chart-main');
  if (charts.main) charts.main.destroy();

  const temps  = mesures.filter(m => m.type === 'temperature').slice(0, 24).reverse();
  const humids = mesures.filter(m => m.type === 'humidite').slice(0, 24).reverse();
  const phs    = mesures.filter(m => m.type === 'ph_sol').slice(0, 24).reverse();
  const labels = temps.map(m => fmtDate(m.timestamp).slice(6, 14));

  charts.main = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Température (°C)', data: temps.map(m => m.valeur), borderColor: '#ff7675', backgroundColor: 'rgba(255,118,117,.08)', tension: 0.4, fill: true, pointRadius: 3 },
        { label: 'Humidité (%)',     data: humids.map(m => m.valeur), borderColor: '#74b9ff', backgroundColor: 'rgba(116,185,255,.08)', tension: 0.4, fill: true, pointRadius: 3 },
        { label: 'pH Sol',           data: phs.map(m => m.valeur),   borderColor: '#a29bfe', backgroundColor: 'rgba(162,155,254,.08)', tension: 0.4, fill: true, pointRadius: 3 },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: items => items[0].label,
            label: item => ` ${item.dataset.label}: ${item.formattedValue}`
          }
        }
      },
      scales: {
        x: { grid: { color: '#f1f2f6' }, ticks: { font: { size: 10 } } },
        y: { grid: { color: '#f1f2f6' }, ticks: { font: { size: 10 } }, min: 0 }
      }
    }
  });
}

// ══════════════════════════════════════════
// TABLEAU + PAGINATION
// ══════════════════════════════════════════
function filtrerTableau() {
  const p = document.getElementById('sel-parcelle').value;
  const t = document.getElementById('sel-type').value;
  const filtered = allMesures.filter(m => (!p || m.parcelle === p) && (!t || m.type === t));
  currentPage = 1;
  rendreTableau(filtered);
}

function rendreTableau(mesures) {
  const total = mesures.length;
  const pages = Math.ceil(total / PAGE_SIZE);
  const start = (currentPage - 1) * PAGE_SIZE;
  const slice = mesures.slice(start, start + PAGE_SIZE);

  const wrapper = document.getElementById('table-wrapper');

  if (!slice.length) {
    wrapper.innerHTML = '<div class="loading-msg">Aucune mesure trouvée pour ce filtre.</div>';
    document.getElementById('pagination-bar').innerHTML = '';
    return;
  }

  const badges = {
    temperature: '<span class="type-badge tb-temp">🌡️ Temperature</span>',
    humidite:    '<span class="type-badge tb-hum">💧 Humidité</span>',
    ph_sol:      '<span class="type-badge tb-ph">🧪 pH Sol</span>',
  };

  const etatHTML = m => {
    const al = analyserMesure(m);
    if (!al.length) return '<span class="etat-ok">✓ Normal</span>';
    if (al[0].severity === 'critical') return '<span class="etat-crit">⚠ Critique</span>';
    return '<span class="etat-warn">⚠ Attention</span>';
  };

  wrapper.innerHTML = `
    <div class="table-scroll">
      <table class="mesures-table">
        <thead><tr>
          <th>Capteur ID</th><th>Type</th><th>Valeur</th>
          <th>Unité</th><th>Date &amp; Heure (Heure Locale)</th><th>État</th>
        </tr></thead>
        <tbody>${slice.map(m => {
          const isAnom = m.type === 'humidite' && m.valeur < 30;
          return `<tr class="${isAnom ? 'anom' : ''}">
            <td><strong>${m.capteur_id}</strong></td>
            <td>${badges[m.type] || m.type}${isAnom ? '<span class="anom-badge">ANOMALIE</span>' : ''}</td>
            <td><strong style="color:${isAnom ? '#c0392b' : '#1f2937'}">${m.valeur}</strong></td>
            <td>${m.unite}</td>
            <td>${fmtDate(m.timestamp)}</td>
            <td>${etatHTML(m)}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>`;

  // Pagination
  const pb = document.getElementById('pagination-bar');
  if (pages <= 1) { pb.innerHTML = ''; return; }

  let html = `<button class="pg-btn" onclick="changePage(${currentPage-1})" ${currentPage===1?'disabled':''}>‹</button>`;
  for (let i = 1; i <= Math.min(pages, 7); i++) {
    html += `<button class="pg-btn ${i===currentPage?'active':''}" onclick="changePage(${i})">${i}</button>`;
  }
  if (pages > 7) html += `<span class="pg-info">... ${pages}</span>`;
  html += `<button class="pg-btn" onclick="changePage(${currentPage+1})" ${currentPage===pages?'disabled':''}>›</button>`;
  html += `<span class="pg-info">Page ${currentPage}/${pages} — ${total} mesures</span>`;
  pb.innerHTML = html;
}

function changePage(p) {
  const t  = document.getElementById('sel-type').value;
  const pa = document.getElementById('sel-parcelle').value;
  const filtered = allMesures.filter(m => (!pa || m.parcelle === pa) && (!t || m.type === t));
  const pages = Math.ceil(filtered.length / PAGE_SIZE);
  if (p < 1 || p > pages) return;
  currentPage = p;
  rendreTableau(filtered);
}

// ══════════════════════════════════════════
// MOTEUR ALERTES INTELLIGENTES
// ══════════════════════════════════════════
function analyserMesure(m) {
  const v = m.valeur, t = m.type;
  const res = [];
  if (t === 'temperature') {
    if (v >= 38) res.push({ severity:'critical', titre:'Température critique', message:`${v}°C détecté — stress thermique grave pour les cultures.`, reco:'💧 Irriguer immédiatement. Voile d\'ombrage recommandé.' });
    else if (v >= 34) res.push({ severity:'warn', titre:'Température élevée', message:`${v}°C — photosynthèse impactée, surveillance nécessaire.`, reco:'🌊 Augmenter la fréquence d\'irrigation.' });
    else if (v <= 16) res.push({ severity:'warn', titre:'Température basse', message:`${v}°C — risque de ralentissement de croissance.`, reco:'🌿 Protéger les jeunes pousses. Éviter l\'arrosage en soirée.' });
  }
  if (t === 'humidite') {
    if (v < 25) res.push({ severity:'critical', titre:'Humidité critique — sécheresse', message:`${v}% — sol très sec, flétrissement imminent.`, reco:'🚿 Irrigation d\'urgence. Vérifier le système d\'arrosage.' });
    else if (v < 35) res.push({ severity:'warn', titre:'Humidité faible → irrigation recommandée', message:`${v}% — sol sec, les plantes manquent d\'eau.`, reco:'💦 Programmer une irrigation dans les 6 heures.' });
    else if (v > 90) res.push({ severity:'warn', titre:'Humidité excessive', message:`${v}% — risque de maladies fongiques.`, reco:'🍄 Stopper l\'irrigation. Contrôler le drainage.' });
  }
  if (t === 'ph_sol') {
    if (v < 5.5) res.push({ severity:'critical', titre:'Sol très acide', message:`pH ${v} — absorption des nutriments bloquée.`, reco:'🪨 Apport de chaux agricole recommandé.' });
    else if (v < 6.2) res.push({ severity:'info', titre:'Sol légèrement acide', message:`pH ${v} — légère acidité, surveiller.`, reco:'🔬 Amendement calcaire léger si cultures sensibles.' });
    else if (v > 8.0) res.push({ severity:'critical', titre:'Sol très alcalin', message:`pH ${v} — carence en fer/manganèse probable.`, reco:'🧴 Apport de soufre ou engrais acidifiant.' });
    else if (v > 7.5) res.push({ severity:'warn', titre:'Sol légèrement alcalin', message:`pH ${v} — réduire les apports calcaires.`, reco:'📊 Ajuster les engrais. Favoriser l\'azote ammoniacal.' });
  }
  return res;
}

function getBulletin(t, h, p) {
  const li = [];
  if (t >= 38) li.push(['🌡️', `Chaleur intense (${t.toFixed(1)}°C) — stress thermique actif`]);
  else if (t >= 34) li.push(['☀️', `Températures chaudes (${t.toFixed(1)}°C) — surveiller`]);
  else if (t >= 20) li.push(['✅', `Température optimale (${t.toFixed(1)}°C) — conditions favorables`]);
  else li.push(['❄️', `Températures fraîches (${t.toFixed(1)}°C) — protéger les cultures`]);
  if (h < 30) li.push(['🏜️', `Sol très sec (${h.toFixed(0)}%) — irrigation urgente`]);
  else if (h < 50) li.push(['💧', `Humidité modérée (${h.toFixed(0)}%) — surveiller l'arrosage`]);
  else if (h <= 80) li.push(['✅', `Humidité optimale (${h.toFixed(0)}%) — bonnes conditions`]);
  else li.push(['🌊', `Sol trop humide (${h.toFixed(0)}%) — risque fongique`]);
  if (p < 5.5) li.push(['⚗️', `Sol très acide (pH ${p.toFixed(1)}) — amendement nécessaire`]);
  else if (p < 6.2) li.push(['🪨', `Sol légèrement acide (pH ${p.toFixed(1)}) — à surveiller`]);
  else if (p <= 7.2) li.push(['✅', `pH optimal (${p.toFixed(1)}) — bonne disponibilité nutriments`]);
  else li.push(['🧂', `Sol alcalin (pH ${p.toFixed(1)}) — réduire apports calcaires`]);
  return li;
}

// ══════════════════════════════════════════
// ALERTES
// ══════════════════════════════════════════
async function chargerAlertes() {
  try {
    const mesures = await api('/mesures');
    const toutes = [];
    mesures.forEach(m => analyserMesure(m).forEach(a => toutes.push({ ...a, m })));

    const crit = toutes.filter(a => a.severity === 'critical').length;
    const warn = toutes.filter(a => a.severity === 'warn').length;
    const info = toutes.filter(a => a.severity === 'info').length;
    const ok   = mesures.length - toutes.length;

    document.getElementById('akc-crit').textContent = crit;
    document.getElementById('akc-warn').textContent = warn;
    document.getElementById('akc-info').textContent = info;
    document.getElementById('akc-ok').textContent   = Math.max(0, ok);
    document.getElementById('badge-alertes').textContent = crit + warn;

    const container = document.getElementById('alertes-container');
    if (!toutes.length) {
      container.innerHTML = '<div class="loading-msg">✅ Aucune alerte — toutes les parcelles sont en bonne santé.</div>';
      return;
    }

    toutes.sort((a, b) => ({ critical: 0, warn: 1, info: 2 }[a.severity] - { critical: 0, warn: 1, info: 2 }[b.severity]));

    container.innerHTML = toutes.slice(0, 25).map(a => `
      <div class="alerte-card ${a.severity === 'critical' ? 'crit' : a.severity === 'warn' ? 'warn' : 'info'}">
        <div class="al-top">
          <div class="al-title">${a.titre}</div>
          <span class="al-badge ${a.severity === 'critical' ? 'ab-crit' : a.severity === 'warn' ? 'ab-warn' : 'ab-info'}">
            ${a.severity === 'critical' ? 'CRITIQUE' : a.severity === 'warn' ? 'ATTENTION' : 'INFO'}
          </span>
        </div>
        <div class="al-meta">Capteur ${a.m.capteur_id} · ${a.m.parcelle || '—'} · ${fmtDate(a.m.timestamp)}</div>
        <div class="al-msg">${a.message}</div>
        <div class="al-reco">💡 ${a.reco}</div>
      </div>`).join('');

    addLog(`[ALERTES] ${crit} critique(s), ${warn} attention(s), ${info} info(s)`);
    toast(`🚨 ${toutes.length} alerte(s) analysée(s)`);
  } catch (e) {
    toast('❌ Erreur alertes: ' + e.message);
  }
}

// ══════════════════════════════════════════
// COMPARAISON PARCELLES
// ══════════════════════════════════════════
async function chargerComparaison() {
  try {
    const [mesures, moyennes] = await Promise.all([api('/mesures'), api('/temperature_moyenne')]);
    const parcelles = ['Parcelle A', 'Parcelle B', 'Parcelle C'];
    const stats = {};

    parcelles.forEach(p => {
      const d = mesures.filter(m => m.parcelle === p);
      const avg = t => { const v = d.filter(m => m.type === t).map(m => m.valeur); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
      const mn  = t => { const v = d.filter(m => m.type === t).map(m => m.valeur); return v.length ? Math.min(...v) : null; };
      const mx  = t => { const v = d.filter(m => m.type === t).map(m => m.valeur); return v.length ? Math.max(...v) : null; };
      stats[p] = { mT: avg('temperature'), mnT: mn('temperature'), mxT: mx('temperature'), mH: avg('humidite'), mnH: mn('humidite'), mxH: mx('humidite'), mP: avg('ph_sol'), nb: d.length };
    });

    const score = s => {
      let sc = 100;
      if (!s.mT) return 0;
      if (s.mT >= 38) sc -= 30; else if (s.mT >= 34) sc -= 15;
      if (s.mH < 25) sc -= 35; else if (s.mH < 35) sc -= 20; else if (s.mH > 90) sc -= 10;
      if (s.mP < 5.5 || s.mP > 8) sc -= 25; else if (s.mP < 6.2 || s.mP > 7.5) sc -= 10;
      return Math.max(0, Math.round(sc));
    };

    const scoreColor = s => s >= 75 ? '#27ae60' : s >= 50 ? '#f39c12' : '#e74c3c';

    // Tableau
    document.getElementById('comp-table-wrap').innerHTML = `
      <div style="overflow-x:auto">
        <table class="comp-table">
          <thead><tr>
            <th>Parcelle</th><th>Moy. Temp.</th><th>Min/Max Temp.</th>
            <th>Moy. Humid.</th><th>Min/Max Humid.</th><th>pH Moy.</th>
            <th>Mesures</th><th>Score Sol</th>
          </tr></thead>
          <tbody>${parcelles.map(p => {
            const s = stats[p];
            if (!s.mT) return `<tr><td colspan="8" style="text-align:center;color:#9ca3af;padding:14px">${p} — pas encore de données</td></tr>`;
            const sc = score(s);
            return `<tr>
              <td><strong>${p}</strong></td>
              <td class="${s.mT < 30 ? 'cv-best' : s.mT >= 35 ? 'cv-worst' : ''}">${s.mT.toFixed(1)}°C</td>
              <td style="font-size:11px;color:#9ca3af">${s.mnT ? s.mnT.toFixed(1) : '—'} / ${s.mxT ? s.mxT.toFixed(1) : '—'}°C</td>
              <td class="${s.mH > 50 ? 'cv-best' : s.mH < 30 ? 'cv-worst' : ''}">${s.mH ? s.mH.toFixed(1)+'%' : '—'}</td>
              <td style="font-size:11px;color:#9ca3af">${s.mnH ? s.mnH.toFixed(1) : '—'} / ${s.mxH ? s.mxH.toFixed(1) : '—'}%</td>
              <td>${s.mP ? s.mP.toFixed(2) : '—'}</td>
              <td>${s.nb}</td>
              <td>
                <div class="score-row">
                  <div class="score-track"><div class="score-fill" style="width:${sc}%;background:${scoreColor(sc)}"></div></div>
                  <span style="font-size:11px;font-weight:700;color:${scoreColor(sc)}">${sc}%</span>
                </div>
              </td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>`;

    // Charts comparaison
    dessinerBarComp('chart-comp-temp', parcelles, parcelles.map(p => stats[p].mT || 0), '#ff7675', 'Température °C');
    dessinerBarComp('chart-comp-hum',  parcelles, parcelles.map(p => stats[p].mH || 0), '#74b9ff', 'Humidité %');

    // Recommandations
    document.getElementById('reco-container').innerHTML = `
      <div class="reco-grid">${parcelles.map(p => {
        const s = stats[p];
        if (!s.mT) return `<div class="reco-card"><div class="reco-card-hdr">${p}</div><div class="reco-body"><p style="font-size:11px;color:#9ca3af;padding:8px 0">Données insuffisantes</p></div></div>`;
        const bull = getBulletin(s.mT, s.mH || 60, s.mP || 7);
        return `<div class="reco-card">
          <div class="reco-card-hdr">${p}</div>
          <div class="reco-body">${bull.map(([ico, txt]) => `<div class="reco-row"><span style="font-size:13px">${ico}</span><span>${txt}</span></div>`).join('')}</div>
        </div>`;
      }).join('')}</div>`;

    addLog(`[COMPARAISON] Parcelle A: ${stats['Parcelle A'].mT ? stats['Parcelle A'].mT.toFixed(1) : '--'}°C | B: ${stats['Parcelle B'].mT ? stats['Parcelle B'].mT.toFixed(1) : '--'}°C | C: ${stats['Parcelle C'].mT ? stats['Parcelle C'].mT.toFixed(1) : '--'}°C`);
    toast('📊 Comparaison mise à jour');
  } catch (e) {
    toast('❌ Erreur comparaison: ' + e.message);
  }
}

function dessinerBarComp(id, labels, data, color, label) {
  const ctx = document.getElementById(id);
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label, data: data.map(v => +v.toFixed(2)), backgroundColor: labels.map((_, i) => i === 0 ? color : color + '99'), borderColor: color, borderWidth: 1.5, borderRadius: 6 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { grid: { display: false } }, y: { grid: { color: '#f1f2f6' }, ticks: { font: { size: 10 } } } }
    }
  });
}

// ══════════════════════════════════════════
// ÉVOLUTION CAPTEUR
// ══════════════════════════════════════════
async function chargerEvolution() {
  const id = document.getElementById('sel-capteur-evo').value;
  if (!id) { toast('⚠️ Sélectionnez un capteur'); return; }
  try {
    const data = await api('/evolution/' + id);
    if (!data.length) { toast('Pas de données pour ' + id); return; }

    const vals = data.map(d => d.moyenne);
    const bar = document.getElementById('evo-info-bar');
    bar.style.display = 'flex';
    bar.innerHTML = `
      <div><div class="evo-stat-lbl">Capteur</div><div class="evo-stat-val">${id}</div></div>
      <div><div class="evo-stat-lbl">Nb. heures</div><div class="evo-stat-val">${data.length}</div></div>
      <div><div class="evo-stat-lbl">Moyenne</div><div class="evo-stat-val">${(vals.reduce((a,b)=>a+b)/vals.length).toFixed(2)} ${data[0].unite}</div></div>
      <div><div class="evo-stat-lbl">Min</div><div class="evo-stat-val">${Math.min(...vals).toFixed(2)}</div></div>
      <div><div class="evo-stat-lbl">Max</div><div class="evo-stat-val">${Math.max(...vals).toFixed(2)}</div></div>`;

    const rev = [...data].reverse();
    const ctx = document.getElementById('chart-evo');
    if (charts.evo) charts.evo.destroy();
    charts.evo = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: rev.map(d => fmtDate(d.heure).slice(0, 14)),
        datasets: [
          { label: `Moyenne (${data[0].unite})`, data: rev.map(d => d.moyenne), backgroundColor: 'rgba(39,174,96,.6)', borderColor: '#1e8449', borderWidth: 1.5, borderRadius: 5 },
          { label: 'Min', data: rev.map(d => d.min_valeur), type: 'line', borderColor: '#74b9ff', borderDash: [4, 4], tension: 0.4, pointRadius: 2, fill: false },
          { label: 'Max', data: rev.map(d => d.max_valeur), type: 'line', borderColor: '#ff7675', borderDash: [4, 4], tension: 0.4, pointRadius: 2, fill: false }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { font: { size: 11 }, boxWidth: 12 } } },
        scales: { x: { grid: { display: false }, ticks: { font: { size: 9 } } }, y: { grid: { color: '#f1f2f6' } } }
      }
    });
    addLog(`[ÉVOLUTION] Capteur ${id} — ${data.length} points horaires analysés`);
    toast(`📈 Évolution capteur ${id} affichée`);
  } catch (e) {
    toast('❌ ' + e.message);
  }
}

// ══════════════════════════════════════════
// AUTO-REFRESH 60s
// ══════════════════════════════════════════
setInterval(() => {
  chargerMesures();
  chargerMoyennesParcelle(document.getElementById('sel-parcelle').value || 'Parcelle A');
  addLog(`[AUTO] Actualisation automatique — ${new Date().toLocaleTimeString('fr-FR')}`);
}, 60000);

// ══════════════════════════════════════════
// DÉMARRAGE
// ══════════════════════════════════════════
window.addEventListener('DOMContentLoaded', init);
