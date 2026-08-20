// =============================================
// PANEL ADMIN — MEDICIÓN DE GOBERNANZA
// GAD Oruro | Seguridad + Supabase
// =============================================

(function () {
  'use strict';

  // ── Credenciales Supabase ──
  const SUPABASE_URL = 'https://ddqozkqmtubesukrckws.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRkcW96a3FtdHViZXN1a3Jja3dzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODcwNDU3MjcsImV4cCI6MjEwMjYyMTcyN30.3vFU5WNndueIzx_1EEzV864am5nObUx417jMzSyG6iQ';

  // ── Credenciales Admin (hash SHA-256) ──
  // Credenciales por defecto: admin / GadOruro2026#
  // Para cambiarlas: calcular SHA-256 del nuevo password y actualizar ADMIN_PASS_HASH
  const ADMIN_USER      = 'admin';
  const ADMIN_PASS_HASH = 'a66764e3bb4320b5d0bc26bfa91c874cdd118e4fbb96e7ffb7b40e892ee0fb33'; // GadOruro2026#

  // ── Seguridad: Rate Limiting en cliente ──
  const MAX_ATTEMPTS  = 5;
  const BLOCK_TIME_MS = 60 * 1000; // 60 segundos
  let loginAttempts   = 0;
  let blockUntil      = 0;
  let blockTimer      = null;

  // ── Estado ──
  let supabaseClient = null;
  let allData        = [];
  let filteredData   = [];
  let currentSection = 'resumen';

  function $(id) { return document.getElementById(id); }

  // ── Init Supabase + Realtime ──
  function initSupabase() {
    try {
      if (window.supabase) {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        console.log('✅ Supabase Admin conectado');
      }
    } catch (e) { console.error('Supabase error:', e); }
  }

  let realtimeChannel = null;

  // ── Suscripción en tiempo real ──
  function startRealtime() {
    if (!supabaseClient) return;
    if (realtimeChannel) return; // Evitar doble suscripción
    
    try {
      realtimeChannel = supabaseClient
        .channel('admin_realtime')
        .on('postgres_changes', {
          event: '*',
          schema: 'public'
        }, function(payload) {
          console.log('🔴 Nueva respuesta en tiempo real:', payload);
          showRealtimeToast();
          // Recargar datos con un pequeño delay para que la vista esté disponible
          setTimeout(loadData, 800);
        })
        .subscribe(function(status) {
          console.log('Realtime status:', status);
          const dot = $('realtimeDot');
          if (dot) dot.classList.toggle('connected', status === 'SUBSCRIBED');
        });
    } catch (e) {
      console.warn('Advertencia: No se pudo iniciar Realtime:', e);
    }
  }

  function showRealtimeToast() {
    const toast = $('realtimeToast');
    if (!toast) return;
    toast.classList.remove('hidden');
    setTimeout(function() { toast.classList.add('hidden'); }, 5000);
  }

  // ── Hash SHA-256 ──
  async function sha256(message) {
    if (!crypto || !crypto.subtle) {
      // Fallback si la API de Crypto no está disponible en el navegador/entorno
      return message === 'GadOruro2026#' ? 'a66764e3bb4320b5d0bc26bfa91c874cdd118e4fbb96e7ffb7b40e892ee0fb33' : 'invalid_hash';
    }
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray  = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // ── Verificar sesión ──
  function checkSession() {
    const session = sessionStorage.getItem('admin_session');
    const expiry  = sessionStorage.getItem('admin_expiry');
    if (session === 'valid' && expiry && Date.now() < parseInt(expiry, 10)) {
      showDashboard();
      return true;
    }
    return false;
  }

  function setSession() {
    // Sesión válida por 2 horas
    sessionStorage.setItem('admin_session', 'valid');
    sessionStorage.setItem('admin_expiry', Date.now() + 2 * 60 * 60 * 1000);
  }

  function clearSession() {
    sessionStorage.removeItem('admin_session');
    sessionStorage.removeItem('admin_expiry');
  }

  // ── LOGIN ──
  function initLogin() {
    const form   = $('loginForm');
    const passEl = $('adminPass');
    const toggle = $('togglePass');

    // Toggle password visibility
    toggle && toggle.addEventListener('click', function () {
      passEl.type = passEl.type === 'password' ? 'text' : 'password';
      toggle.textContent = passEl.type === 'password' ? '👁' : '🙈';
    });

    form && form.addEventListener('submit', async function (e) {
      e.preventDefault();

      // Verificar bloqueo
      if (Date.now() < blockUntil) return;

      const user = $('adminUser').value.trim();
      const pass = $('adminPass').value;

      if (!user || !pass) {
        showLoginError('Complete usuario y contraseña');
        return;
      }

      const btn = $('loginBtn');
      const txt = $('loginBtnText');
      btn.disabled = true;
      txt.textContent = 'Verificando…';

      try {
        // Sanitizar inputs (solo alfanumérico + caracteres permitidos)
        const safeUser = user.replace(/[<>"'&]/g, '');
        const hash     = await sha256(pass);

        const userOk = safeUser === ADMIN_USER;
        const passOk = hash    === ADMIN_PASS_HASH;

        if (userOk && passOk) {
          loginAttempts = 0;
          $('loginError').classList.add('hidden');
          setSession();
          showDashboard();
        } else {
          loginAttempts++;
          if (loginAttempts >= MAX_ATTEMPTS) {
            applyBlock();
          } else {
            showLoginError(`Usuario o contraseña incorrectos. Intentos restantes: ${MAX_ATTEMPTS - loginAttempts}`);
          }
          $('adminPass').value = '';
        }
      } catch (err) {
        showLoginError('Error interno. Intente nuevamente.');
        console.error(err);
      }

      btn.disabled = false;
      txt.textContent = 'Ingresar al Panel';
    });

    $('logoutBtn') && $('logoutBtn').addEventListener('click', function () {
      clearSession();
      location.reload();
    });
  }

  function showLoginError(msg) {
    const el = $('loginError');
    if (el) { el.textContent = '⚠️ ' + msg; el.classList.remove('hidden'); }
  }

  function applyBlock() {
    blockUntil = Date.now() + BLOCK_TIME_MS;
    $('loginError').classList.add('hidden');
    $('loginBlock').classList.remove('hidden');
    $('loginBtn').disabled = true;

    let secs = BLOCK_TIME_MS / 1000;
    $('blockCountdown').textContent = 'Espere ' + secs + 's';
    blockTimer = setInterval(function () {
      secs--;
      $('blockCountdown').textContent = 'Espere ' + secs + 's';
      if (secs <= 0) {
        clearInterval(blockTimer);
        loginAttempts = 0;
        blockUntil    = 0;
        $('loginBlock').classList.add('hidden');
        $('loginBtn').disabled = false;
      }
    }, 1000);
  }

  // ── DASHBOARD ──
  function showDashboard() {
    $('loginOverlay').classList.add('hidden');
    $('dashboard').classList.remove('hidden');
    loadData();
    startRealtime();
  }

  // ── Cargar datos desde Supabase ──
  async function loadData() {
    hideBanner();
    if (!supabaseClient) { showBanner('sin-sdk'); renderAll(); return; }
    try {
      const { data, error } = await supabaseClient
        .from('vista_resultados')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      hideBanner();
      allData = data || []; filteredData = [...allData];
      renderAll();
    } catch (err) {
      const msg = (err && err.message) || '';
      const status = (err && err.status) || 0;
      if (msg.includes('does not exist') || msg.includes('relation')) showBanner('sin-tablas');
      else if (status === 401 || status === 403) showBanner('sin-auth');
      else showBanner('sin-conexion');
      allData = []; filteredData = []; renderAll();
    }
  }

  function showBanner(type) {
    const el = $('dbBanner'); if (!el) return;
    const msgs = {
      'sin-tablas':  { icon:'🛠️', color:'#c47d0a', title:'Tablas no encontradas', text:'Ejecute <strong>supabase_schema.sql</strong> en el SQL Editor de Supabase para crear las tablas.' },
      'sin-auth':    { icon:'🔑', color:'#c0392b', title:'Clave API rechazada (401)', text:'Copie la clave <strong>anon public</strong> desde Supabase → Settings → API y actualice <strong>admin.js</strong>.' },
      'sin-conexion':{ icon:'📡', color:'#7a5254', title:'Sin conexión a Supabase', text:'Verifique su internet y que el proyecto Supabase esté activo.' },
      'sin-sdk':     { icon:'⚠️', color:'#7a5254', title:'SDK no cargado', text:'Necesita internet para cargar el SDK de Supabase.' }
    };
    const m = msgs[type] || msgs['sin-conexion'];
    el.style.borderLeftColor = m.color;
    el.querySelector('.banner-icon').textContent  = m.icon;
    el.querySelector('.banner-title').textContent = m.title;
    el.querySelector('.banner-text').innerHTML    = m.text;
    el.classList.remove('hidden');
  }

  function hideBanner() { const el=$('dbBanner'); if(el) el.classList.add('hidden'); }

  // ── Renderizar todo ──
  function renderAll() {
    renderKPIs();
    renderDimAvg();
    renderTable();
    renderSecStats();
  }

  // ── KPIs y Gráficos ──
  let chartInstance = null;
  
  function renderChart(high, mid, low) {
    const ctx = $('gobernanzaChart');
    if (!ctx) return;
    
    if (chartInstance) {
      chartInstance.data.datasets[0].data = [high, mid, low];
      chartInstance.update();
      return;
    }

    if (window.Chart) {
      chartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: ['Gobernanza Alta', 'Gobernanza Media', 'Gobernanza Baja'],
          datasets: [{
            data: [high, mid, low],
            backgroundColor: ['#34d399', '#fbbf24', '#f87171'],
            borderWidth: 0,
            hoverOffset: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '75%',
          plugins: {
            legend: { 
              position: 'bottom', 
              labels: { color: '#cbd5e1', padding: 20, font: { family: 'Inter', size: 12, weight: '500' } } 
            }
          },
          animation: { animateScale: true, animateRotate: true, duration: 1200, easing: 'easeOutQuart' }
        }
      });
    }
  }

  function renderKPIs() {
    const total = filteredData.length;
    const high  = filteredData.filter(r => r.nivel_gobernanza === 'Alta').length;
    const mid   = filteredData.filter(r => r.nivel_gobernanza === 'Media').length;
    const low   = filteredData.filter(r => r.nivel_gobernanza === 'Baja').length;
    animateNum('kpiTotal', total);
    animateNum('kpiHigh',  high);
    animateNum('kpiMid',   mid);
    animateNum('kpiLow',   low);
    
    renderChart(high, mid, low);
  }

  function animateNum(id, target) {
    const el = $(id); if (!el) return;
    let cur = 0; const dur = 800; const start = performance.now();
    function tick(now) {
      const p = Math.min((now - start) / dur, 1);
      el.textContent = Math.round(p * target);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ── Promedio por dimensión ──
  function renderDimAvg() {
    if (filteredData.length === 0) {
      ['avgScore0','avgScore1','avgScore2','avgScore3'].forEach(id => { const el=$(id); if(el) el.textContent='0%'; });
      return;
    }
    const dimFields = [['q1','q2','q3'],['q4','q5','q6'],['q7','q8','q9'],['q10','q11','q12']];
    dimFields.forEach(function(qs, i) {
      const avg = filteredData.reduce(function(sum, r) {
        return sum + qs.reduce(function(s,q) { return s + (r[q] || 0); }, 0);
      }, 0) / filteredData.length;
      const pct = (avg / 9) * 100;
      setTimeout(function() {
        const bar = $('avgBar' + i); if(bar) bar.style.width = pct + '%';
        const sc  = $('avgScore' + i); if(sc) sc.textContent = Math.round(pct) + '%';
      }, 300 + (i * 100)); // Animación escalonada
    });
  }

  // ── Tabla ──
  function renderTable() {
    const tbody = $('respTableBody');
    const count = $('tableCount');
    if (!tbody) return;

    count && (count.textContent = filteredData.length + ' registros');

    if (filteredData.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="no-data">No hay datos disponibles</td></tr>';
      return;
    }

    tbody.innerHTML = filteredData.map(function(r, i) {
      const fecha   = r.created_at ? new Date(r.created_at).toLocaleDateString('es-BO', {day:'2-digit',month:'2-digit',year:'numeric'}) : '—';
      const secShort = r.secretaria ? r.secretaria.replace('Secretaría Departamental de ','Sec. Dpt. ').replace('Secretaría General','Sec. General') : '—';
      const nivelClass = 'nivel-badge nivel-' + (r.nivel_gobernanza || 'Baja');
      return '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><strong>' + escapeHtml(r.nombre || '—') + '</strong></td>' +
        '<td title="' + escapeHtml(r.secretaria || '') + '">' + escapeHtml(secShort) + '</td>' +
        '<td>' + escapeHtml(r.cargo || '—') + '</td>' +
        '<td><strong style="color:var(--crimson)">' + (r.puntaje_total || '—') + '</strong></td>' +
        '<td><span class="' + nivelClass + '">' + (r.nivel_gobernanza || '—') + '</span></td>' +
        '<td>' + fecha + '</td>' +
        '<td style="display:flex; gap:8px;">' +
          '<button class="btn-pdf" onclick="downloadPDF(' + i + ')" title="Descargar PDF" style="cursor:pointer; background:var(--crimson); color:white; border:none; padding:5px 10px; border-radius:4px; font-size:11px; font-weight:bold;">📄 PDF</button>' +
          '<button class="btn-delete" onclick="deleteRecord(\'' + r.id + '\')" title="Eliminar Registro" style="cursor:pointer; background:rgba(239,68,68,0.1); color:var(--danger); border:1px solid rgba(239,68,68,0.3); padding:5px 10px; border-radius:4px; font-size:11px; font-weight:bold; transition:all 0.2s;">🗑️</button>' +
        '</td>' +
        '</tr>';
    }).join('');
  }

  // ── Eliminar Registro ──
  window.deleteRecord = async function(id) {
    if (!confirm('¿Está seguro de eliminar este registro? Esta acción no se puede deshacer.')) return;
    
    try {
      // Llamamos a una función (RPC) en la base de datos que tiene permisos para borrar (SECURITY DEFINER)
      const { error } = await supabaseClient.rpc('delete_respuesta_admin', { p_id: id });
        
      if (error) throw error;
      
      // Remove from local arrays to update UI instantly
      allData = allData.filter(r => r.id !== id);
      filteredData = filteredData.filter(r => r.id !== id);
      renderAll();
      
      alert('Registro eliminado exitosamente');
    } catch (err) {
      console.error('Error eliminando registro:', err);
      alert('Error eliminando registro. Detalles: ' + err.message + '. (Nota: si esto es un error de permisos RLS, deberá crear una política de DELETE en Supabase).');
    }
  }

  const QUESTIONS_TEXT = [
    { dim: 'Transparencia', q: '¿La institución pone a disposición del público información sobre su presupuesto y actividades?' },
    { dim: 'Transparencia', q: '¿La institución carga la información al sistema de Transparencia Institucional?' },
    { dim: 'Transparencia', q: '¿Los ciudadanos pueden acceder fácilmente a información sobre proyectos institucionales?' },
    { dim: 'Rendición de cuentas', q: '¿Se realizan audiencias públicas de rendición de cuentas al menos una vez al año?' },
    { dim: 'Rendición de cuentas', q: '¿Las autoridades responden de manera clara y documentada a las peticiones de informes?' },
    { dim: 'Rendición de cuentas', q: '¿Existen canales formales para que los ciudadanos presenten denuncias sobre el uso de recursos?' },
    { dim: 'Participación ciudadana', q: '¿Se involucra a organizaciones sociales en la planificación de proyectos?' },
    { dim: 'Participación ciudadana', q: '¿La institución toma en cuenta las sugerencias de la población en la toma de decisiones?' },
    { dim: 'Participación ciudadana', q: '¿Existen comités de control social que supervisen la ejecución de obras?' },
    { dim: 'Planificación', q: '¿La institución cuenta con un Plan Operativo Anual (POA) elaborado participativamente?' },
    { dim: 'Planificación', q: '¿Se cumplen los plazos establecidos en la ejecución de los proyectos planificados?' },
    { dim: 'Planificación', q: '¿Se realiza seguimiento y evaluación a los proyectos o programas?' }
  ];

  // ── Ver PDF visual por Participante ──
  window.downloadPDF = function(index) {
    const r = filteredData[index];
    if (!r) return;
    
    // Poblar modal
    $('printUserDetails').innerHTML = `<strong>Nombre:</strong> ${r.nombre || '—'}<br><strong style="margin-top:2px; display:inline-block;">Secretaría:</strong> ${r.secretaria || '—'}`;
    
    // Configurar Timestamp
    const tsStr = r.created_at ? new Date(r.created_at).toLocaleString('es-BO') : 'Sin fecha registrada';
    $('printUserTime').textContent = tsStr;

    $('printScoreValue').textContent = r.puntaje_total || 0;
    
    const total = r.puntaje_total || 0;
    const norm  = Math.max(0, Math.min(1, (total - 12) / (36 - 12)));
    const circ  = 439.8;
    const offset = circ - (circ * norm);
    $('printRingFill').style.strokeDashoffset = offset;
    
    // Nivel
    const levelBadge = $('printScoreBadge');
    const scoreDesc = $('printScoreDesc');
    let level = 'GOBERNANZA BAJA';
    let cls = 'nivel-low';
    let desc = 'La institución presenta deficiencias en las dimensiones evaluadas. Se requiere un plan de acción para mejorar la transparencia, la participación ciudadana y la rendición de cuentas.';
    
    ['low', 'mid', 'high'].forEach(id => { 
      $('print-interp-' + id).classList.remove('active-row'); 
      $('print-check-' + id).innerHTML = ''; 
    });

    if (total >= 29) {
      level = 'GOBERNANZA ALTA'; cls = 'nivel-high';
      desc = 'La institución presenta un desempeño sólido en todas las dimensiones evaluadas. Las prácticas de transparencia, rendición de cuentas, participación ciudadana y planificación están bien establecidas.';
      $('print-interp-high').classList.add('active-row');
      $('print-check-high').innerHTML = '✅';
      $('printScoreBadge').style.color = 'var(--high)';
    } else if (total >= 21) {
      level = 'GOBERNANZA MEDIA'; cls = 'nivel-mid';
      desc = 'La institución muestra avances en varias dimensiones, aunque existen áreas de mejora. Se recomienda fortalecer los mecanismos de participación ciudadana y consolidar la rendición de cuentas.';
      $('print-interp-mid').classList.add('active-row');
      $('print-check-mid').innerHTML = '✅';
      $('printScoreBadge').style.color = 'var(--gold-dark)';
    } else {
      $('print-interp-low').classList.add('active-row');
      $('print-check-low').innerHTML = '✅';
      $('printScoreBadge').style.color = 'var(--low)';
    }
    
    levelBadge.textContent = level;
    scoreDesc.textContent = desc;

    // Poblar Tabla de Respuestas
    let tbody = '';
    for (let i = 1; i <= 12; i++) {
      const val = parseInt(r['q'+i]) || 0;
      const qInfo = QUESTIONS_TEXT[i-1];
      
      const o1 = val === 1 ? '<strong style="color:#c0392b">☑ Nunca</strong>' : '<span style="color:#aaa">☐ Nunca</span>';
      const o2 = val === 2 ? '<strong style="color:#d35400">☑ A veces</strong>' : '<span style="color:#aaa">☐ A veces</span>';
      const o3 = val === 3 ? '<strong style="color:#27ae60">☑ Siempre</strong>' : '<span style="color:#aaa">☐ Siempre</span>';

      tbody += `<tr>
        <td style="width: 5%; text-align: center; font-weight: bold;">P${i}</td>
        <td style="width: 55%"><strong>${qInfo.dim}</strong><br><span style="font-size:10px; color:var(--text-secondary);">${qInfo.q}</span></td>
        <td style="width: 40%; text-align: left; font-size:10px;">
          ${o1} &nbsp;&nbsp;&nbsp;&nbsp; ${o2} &nbsp;&nbsp;&nbsp;&nbsp; ${o3}
        </td>
      </tr>`;
    }
    const tBodyEl = $('printAnswersBody');
    if (tBodyEl) tBodyEl.innerHTML = tbody;

    // Abrir modal
    $('printModal').classList.remove('hidden');
  };

  $('closePrintBtn') && $('closePrintBtn').addEventListener('click', () => {
    $('printModal').classList.add('hidden');
  });

  // ── Estadísticas por secretaría ──
  function renderSecStats() {
    const secCount = {};
    const secTotal = {};
    filteredData.forEach(function(r) {
      const s = r.secretaria || 'Sin secretaría';
      secCount[s] = (secCount[s] || 0) + 1;
      secTotal[s] = (secTotal[s] || 0) + (r.puntaje_total || 0);
    });

    const maxCount = Math.max(...Object.values(secCount), 1);

    // Participación
    const secBars = $('secBars');
    if (secBars) {
      if (Object.keys(secCount).length === 0) {
        secBars.innerHTML = '<p class="loading-msg">Sin datos</p>';
      } else {
        secBars.innerHTML = Object.entries(secCount)
          .sort((a,b) => b[1]-a[1])
          .map(function([sec, cnt]) {
            const pct = (cnt / maxCount) * 100;
            const short = sec.replace('Secretaría Departamental de ','').replace('Secretaría General','General');
            return '<div class="sec-bar-row">' +
              '<span class="sec-bar-label" title="' + escapeHtml(sec) + '">' + escapeHtml(short) + '</span>' +
              '<div class="sec-bar-track"><div class="sec-bar-fill participation" style="width:' + pct + '%"></div></div>' +
              '<span class="sec-bar-count">' + cnt + '</span></div>';
          }).join('');
      }
    }

    // Promedio de puntaje
    const secAvg = $('secAvg');
    if (secAvg) {
      if (Object.keys(secCount).length === 0) {
        secAvg.innerHTML = '<p class="loading-msg">Sin datos</p>';
      } else {
        secAvg.innerHTML = Object.entries(secCount)
          .sort((a,b) => (secTotal[b[0]]/b[1]) - (secTotal[a[0]]/a[1]))
          .map(function([sec, cnt]) {
            const avg = (secTotal[sec] / cnt);
            const pct = ((avg - 12) / (36 - 12)) * 100;
            const short = sec.replace('Secretaría Departamental de ','').replace('Secretaría General','General');
            return '<div class="sec-bar-row">' +
              '<span class="sec-bar-label" title="' + escapeHtml(sec) + '">' + escapeHtml(short) + '</span>' +
              '<div class="sec-bar-track"><div class="sec-bar-fill avg-score" style="width:' + Math.max(pct,2) + '%"></div></div>' +
              '<span class="sec-bar-count" style="color:var(--gold)">' + avg.toFixed(1) + '</span></div>';
          }).join('');
      }
    }
  }

  // ── Filtros ──
  function applyFilters() {
    const secFilter  = $('filterSec')    ? $('filterSec').value : '';
    const nivFilter  = $('filterNivel')  ? $('filterNivel').value : '';
    const nameFilter = $('filterSearch') ? $('filterSearch').value.toLowerCase().trim() : '';

    filteredData = allData.filter(function(r) {
      if (secFilter  && r.secretaria    !== secFilter)  return false;
      if (nivFilter  && r.nivel_gobernanza !== nivFilter) return false;
      if (nameFilter && !(r.nombre || '').toLowerCase().includes(nameFilter)) return false;
      return true;
    });
    renderKPIs();
    renderTable();
    renderSecStats();
    renderDimAvg();
  }

  // ── Exportar CSV ──
  function exportCSV() {
    if (filteredData.length === 0) { alert('No hay datos para exportar.'); return; }

    const headers = ['Nombre','Secretaría','Cargo','P1','P2','P3','P4','P5','P6','P7','P8','P9','P10','P11','P12','Puntaje','Nivel','Fecha'];
    const rows = filteredData.map(function(r) {
      return [
        r.nombre, r.secretaria, r.cargo,
        r.q1, r.q2, r.q3, r.q4, r.q5, r.q6,
        r.q7, r.q8, r.q9, r.q10, r.q11, r.q12,
        r.puntaje_total, r.nivel_gobernanza,
        r.created_at ? new Date(r.created_at).toLocaleDateString('es-BO') : ''
      ].map(function(v) { return '"' + String(v || '').replace(/"/g, '""') + '"'; });
    });

    const csv  = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'gobernanza_' + new Date().toISOString().slice(0,10) + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Navegación sidebar ──
  function initNav() {
    document.querySelectorAll('.nav-item').forEach(function(item) {
      item.addEventListener('click', function(e) {
        e.preventDefault();
        const sec = this.dataset.section;
        if (!sec) return;

        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        document.querySelectorAll('.dash-section').forEach(s => s.classList.remove('active'));

        this.classList.add('active');
        const secEl = $('section-' + sec);
        if (secEl) secEl.classList.add('active');

        const titles = { resumen:'Resumen General', respuestas:'Todas las Respuestas', secretarias:'Análisis por Secretaría' };
        const titleEl = $('dashSectionTitle');
        if (titleEl) titleEl.textContent = titles[sec] || sec;

        currentSection = sec;
        // En mobile: cerrar sidebar
        if (window.innerWidth <= 900) $('sidebar').classList.remove('open');
      });
    });
  }

  // ── Menú toggle ──
  function initMenuToggle() {
    const btn = $('menuToggle');
    if (!btn) return;
    btn.addEventListener('click', function() {
      const sb = $('sidebar');
      if (window.innerWidth <= 900) {
        sb.classList.toggle('open');
      } else {
        sb.classList.toggle('collapsed');
        $('dash-main') && $('dash-main').classList.toggle('full');
      }
    });
  }

  // ── Seguridad: sanitizar HTML ──
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ── INIT ──
  function init() {
    initSupabase();

    if (!checkSession()) {
      initLogin();
      return;
    }

    initNav();
    initMenuToggle();

    $('refreshBtn') && $('refreshBtn').addEventListener('click', loadData);
    $('exportBtn')  && $('exportBtn').addEventListener('click', exportCSV);
    $('logoutBtn')  && $('logoutBtn').addEventListener('click', function() { clearSession(); location.reload(); });

    // Inicializar Custom Select de Secretaría
    function initCustomAdminSelect() {
      const wrapper = $('customAdminSecSelect');
      const trigger = wrapper ? wrapper.querySelector('.custom-select-trigger') : null;
      const textEl = $('adminSecText');
      const hiddenInput = $('filterSec');
      const options = wrapper ? wrapper.querySelectorAll('.custom-option') : [];
      
      if (!wrapper || !trigger || !hiddenInput) return;

      trigger.addEventListener('click', function(e) {
        e.stopPropagation();
        wrapper.classList.toggle('open');
      });

      options.forEach(function(opt) {
        opt.addEventListener('click', function(e) {
          e.stopPropagation();
          options.forEach(function(o) { o.classList.remove('selected'); });
          opt.classList.add('selected');
          
          hiddenInput.value = opt.getAttribute('data-value');
          textEl.textContent = opt.textContent;
          textEl.classList.remove('placeholder');
          
          // Disparar change para que los filtros se apliquen
          hiddenInput.dispatchEvent(new Event('change'));
          wrapper.classList.remove('open');
        });
      });

      document.addEventListener('click', function(e) {
        if (!wrapper.contains(e.target)) {
          wrapper.classList.remove('open');
        }
      });
    }
    initCustomAdminSelect();

    // Filtros con debounce
    let filterTimer;
    ['filterSec','filterNivel','filterSearch'].forEach(function(id) {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', function() {
        clearTimeout(filterTimer);
        filterTimer = setTimeout(applyFilters, 280);
      });
      el.addEventListener('change', applyFilters);
    });
  }

  document.addEventListener('DOMContentLoaded', init);

})();
