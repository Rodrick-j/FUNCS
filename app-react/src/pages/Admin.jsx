import React, { useState, useEffect } from 'react';
import { supabaseClient } from '../supabaseClient';
import '../Admin.css';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

ChartJS.register(ArcElement, Tooltip, Legend);

export default function Admin() {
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

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState('resumen');
  
  // Data state
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Filters state
  const [filterSec, setFilterSec] = useState('');
  const [filterNivel, setFilterNivel] = useState('');

  // Detail modal state
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const ADMIN_USER = 'admin';
  const ADMIN_PASS_HASH = 'a66764e3bb4320b5d0bc26bfa91c874cdd118e4fbb96e7ffb7b40e892ee0fb33';

  async function sha256(message) {
    if (!crypto || !crypto.subtle) return 'invalid_hash';
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray  = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    const hash = await sha256(password);
    if (username === ADMIN_USER && hash === ADMIN_PASS_HASH) {
      setIsAuthenticated(true);
      setError('');
      loadData();
    } else {
      setError('⚠️ Usuario o contraseña incorrectos');
    }
  };

  const loadData = async () => {
    setLoading(true);
    // Leemos de la vista vista_resultados que une registros y respuestas
    const { data: records, error } = await supabaseClient
      .from('vista_resultados')
      .select('*')
      .order('created_at', { ascending: false });
      
    if (!error && records) {
      setData(records);
    } else {
      console.error(error);
    }
    setLoading(false);
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setData([]);
  };
  
  const deleteRecord = async (id) => {
    if (!window.confirm('¿Está seguro de eliminar este registro? Esta acción no se puede deshacer.')) return;
    
    try {
      const { error } = await supabaseClient.rpc('delete_respuesta_admin', { p_id: id });
      if (error) throw error;
      
      setData(prev => prev.filter(r => r.id !== id));
      alert('✅ Registro eliminado correctamente');
    } catch (err) {
      console.error(err);
      alert('Error al eliminar el registro');
    }
  };

  const openDetailModal = async (row) => {
    setDetailLoading(true);
    setDetailModalOpen(true);
    try {
      let extraData = { edu: null, dep: null, cul: null };
      const { data: resData } = await supabaseClient.from('respuestas').select('registro_id').eq('id', row.id).single();
      if (resData?.registro_id) {
        const [resEdu, resDep, resCul] = await Promise.all([
          supabaseClient.from('respuestas_educacion').select('*').eq('registro_id', resData.registro_id).maybeSingle(),
          supabaseClient.from('respuestas_deportes').select('*').eq('registro_id', resData.registro_id).maybeSingle(),
          supabaseClient.from('respuestas_cultura').select('*').eq('registro_id', resData.registro_id).maybeSingle()
        ]);
        extraData.edu = resEdu?.data || null;
        extraData.dep = resDep?.data || null;
        extraData.cul = resCul?.data || null;
      }
      setDetailData({ ...row, ...extraData });
    } catch (err) {
      console.warn('Error fetching details', err);
      setDetailData(row);
    }
    setDetailLoading(false);
  };

  const downloadPDF = async (row) => {
    try {
      // Intentar obtener los datos extras
      let edu = null, dep = null, cul = null;
      try {
        const { data: resData } = await supabaseClient.from('respuestas').select('registro_id').eq('id', row.id).single();
        if (resData?.registro_id) {
          const [resEdu, resDep, resCul] = await Promise.all([
            supabaseClient.from('respuestas_educacion').select('*').eq('registro_id', resData.registro_id).maybeSingle(),
            supabaseClient.from('respuestas_deportes').select('*').eq('registro_id', resData.registro_id).maybeSingle(),
            supabaseClient.from('respuestas_cultura').select('*').eq('registro_id', resData.registro_id).maybeSingle()
          ]);
          edu = resEdu.data;
          dep = resDep.data;
          cul = resCul.data;
        }
      } catch (err) {
        console.warn('No se pudieron obtener datos extra:', err);
      }

      const doc = new jsPDF();
      
      // Intentar añadir el logo (logo.png)
      try {
        const logoUrl = '/logo.png';
        const img = new Image();
        img.src = logoUrl;
        await new Promise((resolve) => {
          img.onload = resolve;
          img.onerror = resolve;
        });
        if (img.width > 0) {
          const ratio = img.height / img.width;
          const w = 15;
          const h = w * ratio;
          doc.addImage(img, 'PNG', 14, 10, w, h);
        }
      } catch(e) {}

      doc.setFontSize(18);
      doc.setTextColor(156, 26, 35); // Crimson
      doc.text('REPORTE DE GOBERNANZA - GAD ORURO', 40, 22);
      
      doc.setFontSize(11);
      doc.setTextColor(50, 50, 50);
      doc.text(`Fecha: ${new Date(row.created_at).toLocaleDateString('es-BO')}`, 14, 45);
      doc.text(`Encuestado: ${row.nombres || ''} ${row.apellidos || ''}`, 14, 52);
      doc.text(`Secretaría: ${row.secretaria || '—'}`, 14, 59);
      doc.text(`Cargo: ${row.cargo || '—'} (Ítem: ${row.numero_item || '—'})`, 14, 66);
      
      // Totals
      doc.setFontSize(12);
      doc.setTextColor(156, 26, 35);
      doc.text(`Puntaje Total: ${row.puntaje_total ?? 0} / 36`, 130, 52);
      doc.text(`Nivel de Gobernanza: ${row.nivel_gobernanza || 'No asignado'}`, 130, 59);
      
      const tableData = QUESTIONS_TEXT.map((item, index) => {
        const val = row[`q${index + 1}`] || 0;
        let vote = 'No respondió';
        if (val === 1) vote = 'Nunca';
        else if (val === 2) vote = 'A veces';
        else if (val === 3) vote = 'Siempre';
        
        return [
          (index + 1).toString(),
          item.dim,
          item.q,
          vote
        ];
      });

      autoTable(doc, {
        startY: 75,
        head: [['Nº', 'Dimensión', 'Pregunta', 'Respuesta']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [156, 26, 35] },
        styles: { fontSize: 8 },
        columnStyles: {
          0: { cellWidth: 10 },
          1: { cellWidth: 35 },
          2: { cellWidth: 'auto' },
          3: { cellWidth: 25, fontStyle: 'bold' }
        }
      });
      
      let nextY = doc.lastAutoTable.finalY + 15;
      
      const mapNPS = (val) => {
        if (val === 1) return 'No';
        if (val === 2) return 'Parcial';
        if (val === 3) return 'Sí';
        return 'No respondió';
      };

      // Sector Educación
      doc.setFontSize(12); doc.setTextColor(156, 26, 35);
      doc.text('Sector Educación', 14, nextY);
      if (edu) {
        autoTable(doc, {
          startY: nextY + 3,
          head: [['Dimensión', 'Pregunta', 'Respuesta']],
          body: [
            ['Educación y Salud', '¿Existen planes, programas o proyectos relacionados con la temática de despatriarcalización en Educación?', mapNPS(edu.q1)],
            ['Educación y Salud', '¿Existen planes, programas o proyectos relacionados con la temática de despatriarcalización en Salud?', mapNPS(edu.q2)]
          ],
          theme: 'grid',
          headStyles: { fillColor: [156, 26, 35] },
          styles: { fontSize: 8 },
          columnStyles: { 0: { cellWidth: 35 }, 1: { cellWidth: 'auto' }, 2: { cellWidth: 25, fontStyle: 'bold' } }
        });
        nextY = doc.lastAutoTable.finalY + 15;
      } else {
        doc.setFontSize(10); doc.setTextColor(100, 100, 100);
        doc.text('El encuestado no llenó esta sección.', 14, nextY + 6);
        nextY += 15;
      }
      
      // Sector Deportes
      if (nextY > 250) { doc.addPage(); nextY = 20; }
      doc.setFontSize(12); doc.setTextColor(156, 26, 35);
      doc.text('Sector Deportes', 14, nextY);
      if (dep) {
        autoTable(doc, {
          startY: nextY + 3,
          head: [['Dimensión', 'Pregunta', 'Respuesta']],
          body: [
            ['Desarrollo Productivo', '¿Existen políticas, planes o programas de fomento a la producción con enfoque de género?', mapNPS(dep.q1)],
            ['Desarrollo Productivo', '¿Se promueve la participación de mujeres en proyectos productivos?', mapNPS(dep.q2)],
            ['Desarrollo Productivo', '¿Se apoya a emprendimientos liderados por mujeres?', mapNPS(dep.q3)],
            ['Desarrollo Productivo', '¿Existen programas de capacitación técnica para mujeres?', mapNPS(dep.q4)]
          ],
          theme: 'grid',
          headStyles: { fillColor: [156, 26, 35] },
          styles: { fontSize: 8 },
          columnStyles: { 0: { cellWidth: 35 }, 1: { cellWidth: 'auto' }, 2: { cellWidth: 25, fontStyle: 'bold' } }
        });
        nextY = doc.lastAutoTable.finalY + 15;
      } else {
        doc.setFontSize(10); doc.setTextColor(100, 100, 100);
        doc.text('El encuestado no llenó esta sección.', 14, nextY + 6);
        nextY += 15;
      }
      
      // Sector Cultura
      if (nextY > 250) { doc.addPage(); nextY = 20; }
      doc.setFontSize(12); doc.setTextColor(156, 26, 35);
      doc.text('Sector Culturas y Saberes', 14, nextY);
      if (cul) {
        autoTable(doc, {
          startY: nextY + 3,
          head: [['Dimensión', 'Pregunta', 'Respuesta (Texto)', 'Potencial Turístico']],
          body: [
            ['Saberes y conocimientos ancestrales', '¿Qué saberes o conocimientos ancestrales se practican en la ETA?', cul.saberes_texto || 'No respondió', cul.saberes_pot || 'N/A'],
            ['Costumbres y tradiciones', '¿Qué costumbres, festividades y/o rituales se practican actualmente?', cul.costumbres_texto || 'No respondió', cul.costumbres_pot || 'N/A']
          ],
          theme: 'grid',
          headStyles: { fillColor: [156, 26, 35] },
          styles: { fontSize: 8 },
          columnStyles: { 0: { cellWidth: 35 }, 1: { cellWidth: 45 }, 2: { cellWidth: 'auto' }, 3: { cellWidth: 25, fontStyle: 'bold' } }
        });
      } else {
        doc.setFontSize(10); doc.setTextColor(100, 100, 100);
        doc.text('El encuestado no llenó esta sección.', 14, nextY + 6);
      }
      
      doc.save(`Encuesta_Gobernanza_${row.nombres ? row.nombres.replace(/\s+/g, '') : 'Registro'}.pdf`);
    } catch (e) {
      console.error(e);
      alert('Error generando PDF. Asegúrese de estar en un entorno seguro o tener las librerías cargadas.');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="admin-wrapper">
        <div className="login-overlay" id="loginOverlay" style={{ display: 'flex' }}>
          <div className="login-card">
            <div className="login-logo">
              <h1 className="login-title">Panel Administrador</h1>
              <p className="login-sub">GAD Oruro — Medición de Gobernanza</p>
            </div>
            <form onSubmit={handleLogin} noValidate autoComplete="off">
              <div className="login-field">
                <label className="login-label">USUARIO</label>
                <div className="login-input-wrap">
                  <input type="text" className="login-input" placeholder="administración" value={username} onChange={e => setUsername(e.target.value)} />
                </div>
              </div>
              <div className="login-field">
                <label className="login-label">CONTRASEÑA</label>
                <div className="login-input-wrap">
                  <input type="password" className="login-input" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} />
                </div>
              </div>
              {error && <div className="login-error">{error}</div>}
              <button type="submit" className="login-btn">Ingresar al Panel</button>
            </form>
            <a href="/" className="back-link">← Volver a la encuesta</a>
          </div>
        </div>
      </div>
    );
  }

  const high = data.filter(r => r.nivel_gobernanza === 'Alta').length;
  const mid = data.filter(r => r.nivel_gobernanza === 'Media').length;
  const low = data.filter(r => r.nivel_gobernanza === 'Baja').length;

  const chartData = {
    labels: ['Gobernanza Alta', 'Gobernanza Media', 'Gobernanza Baja'],
    datasets: [{
      data: [high, mid, low],
      backgroundColor: ['#34d399', '#fbbf24', '#f87171'],
      borderWidth: 0,
      hoverOffset: 8
    }]
  };
  
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '75%',
    plugins: {
      legend: { position: 'bottom', labels: { color: '#cbd5e1', padding: 20, font: { family: 'Inter', size: 12, weight: '500' } } }
    },
    animation: { animateScale: true, animateRotate: true, duration: 1200, easing: 'easeOutQuart' }
  };

  const getAvg = (keys) => {
    if (data.length === 0) return 0;
    const sum = data.reduce((s, r) => s + keys.reduce((s2, k) => s2 + (r[k] || 0), 0), 0);
    return ((sum / data.length) / 9) * 100;
  };

  const pct0 = getAvg(['q1', 'q2', 'q3']);
  const pct1 = getAvg(['q4', 'q5', 'q6']);
  const pct2 = getAvg(['q7', 'q8', 'q9']);
  const pct3 = getAvg(['q10', 'q11', 'q12']);
  
  const filteredData = data.filter(r => {
    if (filterSec && filterSec !== 'Todas' && r.secretaria !== filterSec) return false;
    if (filterNivel && filterNivel !== 'Todos' && r.nivel_gobernanza !== filterNivel) return false;
    return true;
  });

  return (
    <div className="admin-wrapper">
      <div className="dashboard" style={{ display: 'flex' }}>
        <aside className="sidebar">
          <div className="sidebar-logo">
            <div className="sb-icon" style={{width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, rgba(185,28,44,0.3), rgba(156,26,35,0.15))', border: '1px solid rgba(185,28,44,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gold-400)'}}><i className="fa-solid fa-building-columns"></i></div>
            <div className="sb-texts">
              <span className="sb-title">GAD Oruro</span>
              <span className="sb-sub">Panel Administrador</span>
            </div>
          </div>
          <nav className="sidebar-nav">
            <span className="nav-section-label">Principal</span>
            <a href="#" className={`nav-item ${activeSection === 'resumen' ? 'active' : ''}`} onClick={(e) => {e.preventDefault(); setActiveSection('resumen');}}>
              <span className="nav-icon"><i className="fa-solid fa-chart-pie"></i></span>
              <span>Resumen General</span>
            </a>
            <a href="#" className={`nav-item ${activeSection === 'respuestas' ? 'active' : ''}`} onClick={(e) => {e.preventDefault(); setActiveSection('respuestas');}}>
              <span className="nav-icon"><i className="fa-solid fa-table-list"></i></span>
              <span>Respuestas</span>
            </a>
          </nav>
          <div className="sidebar-footer">
            <button className="logout-btn" onClick={handleLogout}><i className="fa-solid fa-right-from-bracket"></i> Cerrar sesión</button>
            <a href="/" className="back-survey-link"><i className="fa-solid fa-arrow-left"></i> Volver a la encuesta</a>
          </div>
        </aside>

        <main className="dash-main">
          <div className="dash-header">
            <div className="dash-title-group">
              <h2 className="dash-title">{activeSection === 'resumen' ? 'Resumen General' : 'Respuestas'}</h2>
              <p className="dash-sub">Datos en tiempo real desde Supabase</p>
            </div>
            <div className="dash-actions">
              <button className="btn-refresh" onClick={loadData}>🔄 Actualizar</button>
            </div>
          </div>

          {activeSection === 'resumen' && (
            <section className="dash-section active">
              <div className="epic-kpi-grid">
                <div className="epic-card kpi-total-epic">
                  <div className="kpi-epic-icon"><i className="fa-solid fa-layer-group"></i></div>
                  <div className="kpi-epic-content">
                    <span className="kpi-epic-title">Total Respuestas</span>
                    <span className="kpi-epic-value">{data.length}</span>
                  </div>
                  <div className="kpi-epic-bg-glow"></div>
                </div>
                <div className="epic-card kpi-high-epic">
                  <div className="kpi-epic-icon"><i className="fa-solid fa-shield-halved"></i></div>
                  <div className="kpi-epic-content">
                    <span className="kpi-epic-title">Gobernanza Alta</span>
                    <span className="kpi-epic-value">{high}</span>
                  </div>
                  <div className="kpi-epic-bg-glow"></div>
                </div>
                <div className="epic-card kpi-mid-epic">
                  <div className="kpi-epic-icon"><i className="fa-solid fa-bolt"></i></div>
                  <div className="kpi-epic-content">
                    <span className="kpi-epic-title">Gobernanza Media</span>
                    <span className="kpi-epic-value">{mid}</span>
                  </div>
                  <div className="kpi-epic-bg-glow"></div>
                </div>
                <div className="epic-card kpi-low-epic">
                  <div className="kpi-epic-icon"><i className="fa-solid fa-triangle-exclamation"></i></div>
                  <div className="kpi-epic-content">
                    <span className="kpi-epic-title">Gobernanza Baja</span>
                    <span className="kpi-epic-value">{low}</span>
                  </div>
                  <div className="kpi-epic-bg-glow"></div>
                </div>
              </div>

              <div className="epic-charts-grid">
                <div className="epic-card chart-card">
                  <h3 className="epic-card-title"><i className="fa-solid fa-chart-pie"></i> Distribución de Niveles</h3>
                  <div className="chart-container">
                    <Doughnut data={chartData} options={chartOptions} />
                  </div>
                </div>

                <div className="epic-card bars-card">
                  <h3 className="epic-card-title"><i className="fa-solid fa-chart-bar"></i> Promedio por Dimensión</h3>
                  <div className="dim-avg-grid">
                    <div className="dim-avg-item">
                      <div className="dim-avg-header">
                        <span className="dim-avg-label">Transparencia</span>
                        <span className="dim-avg-score">{Math.round(pct0)}%</span>
                      </div>
                      <div className="dim-avg-bar-track"><div className="dim-avg-bar" style={{width: `${pct0}%`}}></div></div>
                    </div>
                    <div className="dim-avg-item">
                      <div className="dim-avg-header">
                        <span className="dim-avg-label">Rendición de cuentas</span>
                        <span className="dim-avg-score">{Math.round(pct1)}%</span>
                      </div>
                      <div className="dim-avg-bar-track"><div className="dim-avg-bar" style={{width: `${pct1}%`}}></div></div>
                    </div>
                    <div className="dim-avg-item">
                      <div className="dim-avg-header">
                        <span className="dim-avg-label">Participación ciudadana</span>
                        <span className="dim-avg-score">{Math.round(pct2)}%</span>
                      </div>
                      <div className="dim-avg-bar-track"><div className="dim-avg-bar" style={{width: `${pct2}%`}}></div></div>
                    </div>
                    <div className="dim-avg-item">
                      <div className="dim-avg-header">
                        <span className="dim-avg-label">Planificación</span>
                        <span className="dim-avg-score">{Math.round(pct3)}%</span>
                      </div>
                      <div className="dim-avg-bar-track"><div className="dim-avg-bar" style={{width: `${pct3}%`}}></div></div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeSection === 'respuestas' && (
            <section className="dash-section active">
              <div className="filter-bar">
                <div className="filter-group">
                  <label className="filter-label">Secretaría</label>
                  <select className="filter-select" value={filterSec} onChange={e => setFilterSec(e.target.value)}>
                    <option value="Todas">Todas las Secretarías</option>
                    <option value="Secretaría General">Secretaría General</option>
                    <option value="Secretaría Departamental de Asuntos Jurídicos">Sec. Asuntos Jurídicos</option>
                    <option value="Secretaría Departamental de Planificación del Desarrollo">Sec. Planificación</option>
                    <option value="Secretaría Departamental de Administración y Finanzas Públicas">Sec. Adm. y Finanzas</option>
                    <option value="Secretaría Departamental de Obras Públicas">Sec. Obras Públicas</option>
                    <option value="Secretaría Departamental de Desarrollo Social y Seguridad Alimentaria">Sec. Des. Social</option>
                    <option value="Secretaría Departamental de Cultura y Turismo">Sec. Cultura y Turismo</option>
                    <option value="Secretaría Departamental de Minería y Metalurgia">Sec. Minería</option>
                    <option value="Secretaría Departamental de Desarrollo Productivo e Industria">Sec. Des. Productivo</option>
                    <option value="Secretaría Departamental de Medio Ambiente, Agua y Madre Tierra">Sec. Medio Ambiente</option>
                  </select>
                </div>
                <div className="filter-group">
                  <label className="filter-label">Nivel Gobernanza</label>
                  <select className="filter-select" value={filterNivel} onChange={e => setFilterNivel(e.target.value)}>
                    <option value="Todos">Todos</option>
                    <option value="Alta">Alta</option>
                    <option value="Media">Media</option>
                    <option value="Baja">Baja</option>
                  </select>
                </div>
              </div>
              
              <div className="epic-card table-card" style={{ padding: 0 }}>
                <div className="table-meta">
                  <span className="table-count">{filteredData.length} registros filtrados</span>
                </div>
                <div className="table-wrap">
                  <table className="resp-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Nombres</th>
                        <th>Apellidos</th>
                        <th>Secretaría</th>
                        <th>Cargo</th>
                        <th>Ítem</th>
                        <th>Puntaje</th>
                        <th>Nivel</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? <tr><td colSpan="7" className="table-loading">Cargando...</td></tr> : 
                        filteredData.length === 0 ? <tr><td colSpan="7" className="no-data">No hay datos disponibles</td></tr> :
                        filteredData.map((row, idx) => (
                          <tr key={row.id || idx}>
                            <td>{idx + 1}</td>
                            <td><strong>{row.nombres}</strong></td>
                            <td><strong>{row.apellidos}</strong></td>
                            <td title={row.secretaria}>{row.secretaria?.substring(0,35) + (row.secretaria?.length > 35 ? '...' : '')}</td>
                            <td>{row.cargo}</td>
                            <td>{row.numero_item}</td>
                            <td><strong style={{color: 'var(--crimson-400)'}}>{row.puntaje_total}</strong></td>
                            <td><span className={`nivel-badge nivel-${row.nivel_gobernanza || 'Baja'}`}>{row.nivel_gobernanza || '—'}</span></td>
                            <td style={{ display: 'flex', gap: '8px' }}>
                              <button onClick={() => openDetailModal(row)} style={{ cursor: 'pointer', background: 'var(--gold-500)', color: 'white', border: 'none', padding: '6px 10px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold' }}>👁️ Detalle</button>
                              <button onClick={() => downloadPDF(row)} style={{ cursor: 'pointer', background: 'var(--crimson-600)', color: 'white', border: 'none', padding: '6px 10px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold' }}>📄 PDF</button>
                              <button onClick={() => deleteRecord(row.id)} style={{ cursor: 'pointer', background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)', padding: '6px 10px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold' }}>🗑️</button>
                            </td>
                          </tr>
                        ))
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {detailModalOpen && (
        <div className="login-overlay" style={{ display: 'flex', zIndex: 9999 }}>
          <div className="login-card" style={{ maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto', padding: '30px' }}>
            {detailLoading ? (
              <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Cargando detalles...</p>
            ) : detailData ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h2 className="login-title" style={{ fontSize: '22px' }}>Detalles de Encuesta</h2>
                  <button onClick={() => setDetailModalOpen(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: 'var(--text-muted)' }}>&times;</button>
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '30px', padding: '15px', background: 'var(--bg-subtle)', borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}>
                  <div><strong>Nombre:</strong> {detailData.nombres} {detailData.apellidos}</div>
                  <div><strong>Secretaría:</strong> {detailData.secretaria}</div>
                  <div><strong>Cargo:</strong> {detailData.cargo}</div>
                  <div><strong>Ítem:</strong> {detailData.numero_item}</div>
                  <div><strong>Puntaje:</strong> <span style={{color: 'var(--crimson-500)', fontWeight: 'bold'}}>{detailData.puntaje_total}</span></div>
                  <div><strong>Nivel:</strong> {detailData.nivel_gobernanza}</div>
                </div>

                <h3 style={{ color: 'var(--crimson-700)', marginBottom: '10px' }}>Respuestas de Gobernanza</h3>
                <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', marginBottom: '30px' }}>
                  <table className="resp-table" style={{ margin: 0 }}>
                    <thead><tr><th style={{width: '60px'}}>#</th><th>Pregunta</th><th style={{width: '120px', textAlign: 'center'}}>Respuesta</th></tr></thead>
                    <tbody>
                      {QUESTIONS_TEXT.map((qt, i) => {
                        const val = detailData[`q${i+1}`];
                        let text = 'No respondió';
                        let color = 'var(--text-muted)';
                        let bg = 'transparent';
                        if(val === 1) { text = 'Nunca'; color = 'var(--low)'; bg = 'var(--low-bg)'; }
                        else if(val === 2) { text = 'A veces'; color = 'var(--gold-600)'; bg = 'var(--gold-subtle)'; }
                        else if(val === 3) { text = 'Siempre'; color = 'var(--high)'; bg = 'var(--high-bg)'; }
                        return (
                          <tr key={i}>
                            <td>P{i+1}</td>
                            <td>
                              <strong style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{qt.dim}</strong>
                              <div style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '2px' }}>{qt.q}</div>
                            </td>
                            <td style={{textAlign: 'center'}}>
                              <span style={{ backgroundColor: bg, color: color, padding: '4px 8px', borderRadius: '4px', fontWeight: 'bold', fontSize: '11px' }}>{text}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {detailData.edu && (
                  <>
                    <h3 style={{ color: 'var(--crimson-700)', marginBottom: '10px' }}>Educación</h3>
                    <table className="resp-table" style={{ marginBottom: '30px' }}>
                      <tbody>
                        <tr><td>Q1</td><td>{detailData.edu.q1 === 1 ? 'Nunca' : detailData.edu.q1 === 2 ? 'A veces' : detailData.edu.q1 === 3 ? 'Siempre' : 'No'}</td></tr>
                        <tr><td>Q2</td><td>{detailData.edu.q2 === 1 ? 'Nunca' : detailData.edu.q2 === 2 ? 'A veces' : detailData.edu.q2 === 3 ? 'Siempre' : 'No'}</td></tr>
                      </tbody>
                    </table>
                  </>
                )}

                {detailData.cul && (
                  <>
                    <h3 style={{ color: 'var(--crimson-700)', marginBottom: '10px' }}>Culturas y Saberes</h3>
                    <div style={{ background: 'var(--bg-subtle)', padding: '15px', borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}>
                      <p style={{ marginBottom: '5px' }}><strong>Saberes Ancestrales:</strong></p>
                      <p style={{ whiteSpace: 'pre-wrap', marginBottom: '10px', fontSize: '13px' }}>{detailData.cul.saberes_texto || 'No respondió'}</p>
                      <p style={{ marginBottom: '15px' }}><em>Potencial: {detailData.cul.saberes_pot || 'N/A'}</em></p>
                      
                      <p style={{ marginBottom: '5px' }}><strong>Costumbres y Tradiciones:</strong></p>
                      <p style={{ whiteSpace: 'pre-wrap', marginBottom: '10px', fontSize: '13px' }}>{detailData.cul.costumbres_texto || 'No respondió'}</p>
                      <p><em>Potencial: {detailData.cul.costumbres_pot || 'N/A'}</em></p>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
