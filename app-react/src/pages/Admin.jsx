import React, { useState, useEffect } from 'react';
import { supabaseClient } from '../supabaseClient';
import '../Admin.css';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

ChartJS.register(ArcElement, Tooltip, Legend);

export default function Admin() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState('resumen');
  
  // Data state
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Filters state
  const [filterSec, setFilterSec] = useState('');
  const [filterNivel, setFilterNivel] = useState('');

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
      doc.text(`Encuestado: ${row.nombre || '—'}`, 14, 52);
      doc.text(`Secretaría: ${row.secretaria || '—'}`, 14, 59);
      doc.text(`Cargo: ${row.cargo || '—'}`, 14, 66);
      
      // Totals
      doc.setFontSize(12);
      doc.setTextColor(156, 26, 35);
      doc.text(`Puntaje Total: ${row.puntaje_total} / 36`, 130, 52);
      doc.text(`Nivel de Gobernanza: ${row.nivel_gobernanza}`, 130, 59);
      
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
          head: [['Componente', 'Pregunta', 'Respuesta']],
          body: [
            ['Suficiencia de recursos humanos', '¿Cuenta personal técnico y administrativo suficiente para la gestión y apoyo a los servicios educativos en su jurisdicción?', mapNPS(edu.q1)],
            ['Suficiencia de recursos humanos', '¿Cuenta con suficientes maestros para atender la demanda educativa en su jurisdicción?', mapNPS(edu.q2)]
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
          head: [['Componente', 'Pregunta', 'Respuesta']],
          body: [
            ['Instancia de gestión deportiva', '¿La ETA cuenta con una unidad o responsable institucional de deportes?', mapNPS(dep.q1)],
            ['Programas deportivos', '¿Existen programas deportivos en la ETA, para la población local?', mapNPS(dep.q2)],
            ['Infraestructura deportiva', '¿La infraestructura deportiva de la ETA es suficiente, adecuada y accesible?', mapNPS(dep.q3)],
            ['Personal técnico / entrenadores', '¿Cuenta con personal técnico y/o entrenadores capacitados para implementar programas deportivos?', mapNPS(dep.q4)]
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
      doc.text('Sector Culturas', 14, nextY);
      if (cul) {
        autoTable(doc, {
          startY: nextY + 3,
          head: [['Dimensión', 'Pregunta', 'Respuesta (Texto)', 'Potencial Turístico']],
          body: [
            ['Saberes y conocimientos ancestrales', '¿Qué saberes o conocimientos ancestrales se practican en la ETA?', cul.saberes_texto || '—', cul.saberes_pot || '—'],
            ['Costumbres y tradiciones', '¿Qué costumbres, festividades y/o rituales se practican actualmente?', cul.costumbres_texto || '—', cul.costumbres_pot || '—']
          ],
          theme: 'grid',
          headStyles: { fillColor: [156, 26, 35] },
          styles: { fontSize: 8 },
          columnStyles: { 0: { cellWidth: 35 }, 1: { cellWidth: 50 }, 2: { cellWidth: 'auto' }, 3: { cellWidth: 30, fontStyle: 'bold' } }
        });
      } else {
        doc.setFontSize(10); doc.setTextColor(100, 100, 100);
        doc.text('El encuestado no llenó esta sección.', 14, nextY + 6);
      }
      
      doc.save(`Encuesta_Gobernanza_${row.nombre?.substring(0,10) || 'Registro'}.pdf`);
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
                        <th>Nombre</th>
                        <th>Secretaría</th>
                        <th>Cargo</th>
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
                            <td><strong>{row.nombre}</strong></td>
                            <td title={row.secretaria}>{row.secretaria?.substring(0,35) + (row.secretaria?.length > 35 ? '...' : '')}</td>
                            <td>{row.cargo}</td>
                            <td><strong style={{color: 'var(--crimson-400)'}}>{row.puntaje_total}</strong></td>
                            <td><span className={`nivel-badge nivel-${row.nivel_gobernanza || 'Baja'}`}>{row.nivel_gobernanza || '—'}</span></td>
                            <td style={{ display: 'flex', gap: '8px' }}>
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
    </div>
  );
}
