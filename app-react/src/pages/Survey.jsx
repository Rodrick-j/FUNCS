import React, { useState } from 'react';
import '../Survey.css';
import { supabaseClient } from '../supabaseClient';

const QuestionCard = ({ qId, qNum, label, text, answers, onChange }) => {
  return (
    <div className={`question-card ${answers[qId] ? 'answered' : ''}`} id={`${qId}-card`}>
      <div className="q-header">
        <span className="q-number">{qNum}</span>
        <h3 className="q-indicator-label">{label}</h3>
      </div>
      <p className="q-text">{text}</p>
      <div className="options-row" role="radiogroup">
        <label className="option-btn">
          <input type="radio" name={qId} value="1" checked={answers[qId] === 1} onChange={(e) => onChange(qId, e.target.value)} />
          <span className="opt-num">1</span>
          <span className="opt-label">Nunca</span>
        </label>
        <label className="option-btn">
          <input type="radio" name={qId} value="2" checked={answers[qId] === 2} onChange={(e) => onChange(qId, e.target.value)} />
          <span className="opt-num">2</span>
          <span className="opt-label">A veces</span>
        </label>
        <label className="option-btn">
          <input type="radio" name={qId} value="3" checked={answers[qId] === 3} onChange={(e) => onChange(qId, e.target.value)} />
          <span className="opt-num">3</span>
          <span className="opt-label">Siempre</span>
        </label>
      </div>
    </div>
  );
};

const ComplexQuestionCard = ({ qIdText, qIdPot, qNum, label, text, answers, onChange }) => (
  <div className={`question-card ${answers[qIdText] && answers[qIdPot] ? 'answered' : ''}`} id={`${qIdText}-card`}>
    <div className="q-header">
      <span className="q-number">{qNum}</span>
      <h3 className="q-indicator-label">{label}</h3>
    </div>
    <p className="q-text">{text}</p>
    
    <div className="complex-input-group" style={{ marginTop: '15px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
      <div>
        <label style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--crimson-700)', marginBottom: '5px', display: 'block' }}>Respuesta:</label>
        <textarea 
          className="field-input" 
          style={{ height: '70px', resize: 'none', width: '100%', padding: '10px' }}
          placeholder="Escriba su lista aquí..."
          value={answers[qIdText] || ''} 
          onChange={(e) => onChange(qIdText, e.target.value)} 
        />
      </div>
      <div>
        <label style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--crimson-700)', marginBottom: '5px', display: 'block' }}>Potencial Turístico:</label>
        <div className="options-row" role="radiogroup">
          {['Bajo', 'Medio', 'Alto'].map(pot => (
            <label className="option-btn" key={pot} style={{ flex: 1 }}>
              <input type="radio" name={qIdPot} value={pot} checked={answers[qIdPot] === pot} onChange={(e) => onChange(qIdPot, e.target.value)} />
              <span className="opt-label" style={{ fontSize: '11px', margin: 'auto' }}>{pot}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  </div>
);

export default function Survey() {
  const [currentStep, setCurrentStep] = useState(1);
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [secretaria, setSecretaria] = useState('');
  const [cargo, setCargo] = useState('');
  const [numeroItem, setNumeroItem] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [answers, setAnswers] = useState({});
  const [currentDimension, setCurrentDimension] = useState(0);
  const [selectedCuadro, setSelectedCuadro] = useState(null);
  const [surveyPage, setSurveyPage] = useState(1);

  const handleStart = async (e) => {
    e.preventDefault();
    if (nombres.trim().length >= 3 && apellidos.trim().length >= 3 && cargo.trim() && secretaria && numeroItem.trim()) {
      
      const fullName = `${nombres.trim()} ${apellidos.trim()}`.replace(/\s+/g, ' ');
      
      try {
        // Verificar en la BD si el nombre ya existe
        const { data, error } = await supabaseClient
          .from('registros')
          .select('nombres, apellidos')
          .ilike('nombres', nombres.trim())
          .ilike('apellidos', apellidos.trim())
          .limit(1);
          
        if (error) {
          console.error("Error validando nombre:", error);
          // Si falla la red o BD, podríamos dejarlo pasar o bloquearlo.
        } else if (data && data.length > 0) {
          alert(`El participante "${data[0].nombres} ${data[0].apellidos}" ya ha completado la encuesta anteriormente. Un mismo usuario no puede responder dos veces.`);
          return;
        }
      } catch (err) {
        console.error("Excepción en validación:", err);
      }
      setSurveyPage(1); // Resetear a la primera página de la encuesta
      setCurrentStep(3); // Va directo a la encuesta, omitiendo selección
    } else {
      alert("Por favor, llene TODOS los campos obligatorios (incluyendo Ítem) con información real.");
    }
  };

  const handleAnswer = (qName, value) => {
    if (!isNaN(value) && value !== 'Bajo' && value !== 'Medio' && value !== 'Alto') {
      setAnswers(prev => ({ ...prev, [qName]: parseInt(value) }));
    } else {
      setAnswers(prev => ({ ...prev, [qName]: value }));
    }
  };

  const getExpectedCount = () => {
    return 22; // 12 + 2 + 4 + 4
  };

  const isFinished = Object.keys(answers).length === getExpectedCount() && getExpectedCount() > 0;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleSubmitSurvey = async (e) => {
    e.preventDefault();
    if (isFinished && !isSubmitting) {
      setIsSubmitting(true);
      setSubmitError('');
      try {
        // Generar UUID en el cliente para evitar el error RLS "401 Unauthorized" al hacer .select()
        const newId = crypto.randomUUID();

        const { error: regError } = await supabaseClient
          .from('registros')
          .insert([{ 
            id: newId, 
            nombres: nombres.trim(), 
            apellidos: apellidos.trim(), 
            secretaria: secretaria, 
            cargo: cargo.trim(),
            numero_item: numeroItem.trim()
          }]);
          
        if (regError) throw regError;
        const regId = newId;
        
        let dbErrors = [];
        
        // Guardar Cuadro 7
        const res7 = await supabaseClient.from('respuestas').insert([{
          registro_id: regId, q1: answers.q1, q2: answers.q2, q3: answers.q3, q4: answers.q4, q5: answers.q5, q6: answers.q6, q7: answers.q7, q8: answers.q8, q9: answers.q9, q10: answers.q10, q11: answers.q11, q12: answers.q12
        }]);
        if (res7.error) dbErrors.push('Gobernanza');

        // Guardar Cuadro 25
        const res25 = await supabaseClient.from('respuestas_educacion').insert([{
          registro_id: regId, q1: answers.e_q1, q2: answers.e_q2
        }]);
        if (res25.error) dbErrors.push('Educación (Cuadro 25)');

        // Guardar Cuadro 29
        const res29 = await supabaseClient.from('respuestas_deportes').insert([{
          registro_id: regId, q1: answers.d_q1, q2: answers.d_q2, q3: answers.d_q3, q4: answers.d_q4
        }]);
        if (res29.error) dbErrors.push('Deportes (Cuadro 29)');

        // Guardar Cuadro 39
        const res39 = await supabaseClient.from('respuestas_cultura').insert([{
          registro_id: regId, saberes_texto: answers.saberes_texto, saberes_pot: answers.saberes_pot,
          costumbres_texto: answers.costumbres_texto, costumbres_pot: answers.costumbres_pot
        }]);
        if (res39.error) dbErrors.push('Culturas (Cuadro 39)');

        if (dbErrors.length > 0) {
          throw new Error(`Falta habilitar permisos de inserción en Supabase para las tablas: ${dbErrors.join(', ')}`);
        }
        
        setCurrentStep(4);
      } catch (err) {
        console.error("Error al guardar:", err);
        setSubmitError(err.message || "Hubo un error al guardar las respuestas. Verifique su conexión e intente de nuevo.");
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="survey-wrapper">
      <div className="institutional-bg">
        <div className="orb-1"></div>
        <div className="orb-2"></div>
        <div className="orb-3"></div>
      </div>
      
      {/* ── HELP MODAL ── */}
      {showHelp && (
        <div className="modal-overlay" onClick={() => setShowHelp(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="close-btn" onClick={() => setShowHelp(false)}><i className="fa-solid fa-xmark"></i></button>
            <h3><i className="fa-solid fa-circle-info"></i> Ayuda e Información</h3>
            
            <div className="help-section">
              <h4>¿Cómo llenar la encuesta?</h4>
              <p>Complete sus datos personales (Nombres, Apellidos y Cargo) y seleccione su Secretaría Departamental. Luego responda las preguntas de cada dimensión de manera honesta y objetiva.</p>
            </div>
            
            <div className="help-section">
              <h4>¿Cómo le ayudará esta medición?</h4>
              <p>La evaluación permitirá a la institución identificar áreas de mejora, optimizar la gestión departamental y garantizar una administración pública más transparente y eficiente para todos.</p>
            </div>
          </div>
        </div>
      )}
      
      {/* ── HEADER ── */}
      {currentStep === 1 && (
        <header className="hero-header">
          <button className="help-btn" onClick={() => setShowHelp(true)}>
            <i className="fa-solid fa-circle-info"></i> Ayuda
          </button>
          <img src="logo.png" alt="Logo Oruro" className="hero-logo" />
          <h1 className="hero-title">Medición de <span className="title-highlight">Gobernanza</span></h1>
          <p className="hero-subtitle">Sistema de Evaluación Institucional</p>
        </header>
      )}

      {currentStep > 1 && (
        <header className="mini-header">
          <img src="logo.png" alt="Logo Oruro" className="mini-logo" />
          <div className="mini-header-text">
            <h2>Medición de Gobernanza</h2>
            <button className="help-btn-mini" onClick={() => setShowHelp(true)}>
              <i className="fa-solid fa-circle-info"></i> Ayuda
            </button>
          </div>
        </header>
      )}

      {/* ── PROGRESS TRACKER ── */}
      <div className="step-tracker">
        <div className={`step ${currentStep >= 1 ? 'active' : ''}`}>
          <div className="step-circle">1</div>
          <span className="step-name">Registro</span>
        </div>
        <div className="step-line"></div>
        <div className={`step ${currentStep >= 2 ? 'active' : ''}`}>
          <div className="step-circle">2</div>
          <span className="step-name">Evaluación</span>
        </div>
        <div className="step-line"></div>
        <div className={`step ${currentStep >= 4 ? 'active' : ''}`}>
          <div className="step-circle">3</div>
          <span className="step-name">Resultados</span>
        </div>
      </div>

      <main className="container">
        {/* Paso 1: Registro */}
        {currentStep === 1 && (
          <section className="registro-view">
            <div className="solid-card registro-card">
              <div className="card-header">
                <h2>Registro de Participante</h2>
                <p>Por favor, ingrese sus datos para comenzar la encuesta.</p>
              </div>
              
              <form onSubmit={handleStart} className="registro-form" noValidate autoComplete="off">
                <div className="form-fields">
                  <div className="field-row">
                    <div className="field-group full-width">
                      <label className="field-label">
                        <span className="field-required">*</span> Nombres
                      </label>
                      <div className="input-wrapper">
                        <span className="input-icon"><i className="fa-solid fa-user"></i></span>
                        <input 
                          type="text" 
                          value={nombres}
                          onChange={(e) => setNombres(e.target.value.toUpperCase().replace(/[0-9]/g, ''))}
                          placeholder="Ej. JUAN PABLO" 
                          className="field-input" 
                          required 
                        />
                      </div>
                    </div>
                    <div className="field-group full-width">
                      <label className="field-label">
                        <span className="field-required">*</span> Apellidos
                      </label>
                      <div className="input-wrapper">
                        <span className="input-icon"><i className="fa-solid fa-user-tag"></i></span>
                        <input 
                          type="text" 
                          value={apellidos}
                          onChange={(e) => setApellidos(e.target.value.toUpperCase().replace(/[0-9]/g, ''))}
                          placeholder="Ej. FLORES RAMÍREZ" 
                          className="field-input" 
                          required 
                        />
                      </div>
                    </div>
                  </div>

                  <div className="field-group full-width">
                    <label className="field-label">
                      <span className="field-required">*</span> Secretaría Departamental
                    </label>
                    <div className="input-wrapper custom-select-wrapper">
                      <span className="input-icon"><i className="fa-solid fa-building-columns"></i></span>
                      <select 
                        value={secretaria} 
                        onChange={(e) => setSecretaria(e.target.value)}
                        className="field-input" 
                        style={{ appearance: 'none', background: 'transparent' }}
                        required
                      >
                        <option value="">— Seleccione su secretaría —</option>
                        <option value="Secretaría General">Secretaría General</option>
                        <option value="Secretaría Departamental de Administración y Finanzas Públicas">Administración y Finanzas</option>
                        <option value="Secretaría Departamental de Asuntos Jurídicos">Asuntos Jurídicos</option>
                        <option value="Secretaría Departamental de Planificación del Desarrollo">Planificación del Desarrollo</option>
                        <option value="Secretaría Departamental de Obras Públicas">Obras Públicas</option>
                        <option value="Secretaría Departamental de Desarrollo Productivo y Transformación Industrial">Desarrollo Productivo y Transformación Industrial</option>
                        <option value="Secretaría Departamental de Medio Ambiente, Agua y Madre Tierra">Medio Ambiente, Agua y Madre Tierra</option>
                        <option value="Secretaría Departamental de Desarrollo Social y Seguridad Alimentaria">Desarrollo Social y Seguridad Alimentaria</option>
                        <option value="Secretaría Departamental de Cultura y Turismo">Cultura y Turismo</option>
                        <option value="Secretaría Departamental de Minería y Metalurgia">Minería y Metalurgia</option>
                      </select>
                      <span className="select-arrow"><i className="fa-solid fa-chevron-down"></i></span>
                    </div>
                  </div>

                  <div className="field-group full-width">
                    <label className="field-label">
                      <span className="field-required">*</span> Cargo / Puesto
                    </label>
                    <div className="input-wrapper">
                      <span className="input-icon"><i className="fa-solid fa-briefcase"></i></span>
                      <input 
                        type="text" 
                        value={cargo}
                        onChange={(e) => setCargo(e.target.value)}
                        placeholder="Ej. TÉCNICO ADMINISTRATIVO" 
                        className="field-input" 
                        required 
                      />
                    </div>
                  </div>
                  
                  <div className="field-group full-width">
                    <label className="field-label">
                      <span className="field-required">*</span> Número de Ítem
                    </label>
                    <div className="input-wrapper">
                      <span className="input-icon"><i className="fa-solid fa-id-card"></i></span>
                      <input 
                        type="number" 
                        value={numeroItem}
                        onChange={(e) => setNumeroItem(e.target.value)}
                        placeholder="Ej. 1234" 
                        className="field-input" 
                        required 
                      />
                    </div>
                  </div>
                </div>

                <div className="registro-submit">
                  <button type="submit" className="submit-btn">
                    <span className="btn-icon"><i className="fa-solid fa-clipboard-check"></i></span>
                    <span>Comenzar Encuesta</span>
                  </button>
                </div>
              </form>
            </div>

            <div className="info-cards">
              <div className="info-card solid-card">
                <div className="info-icon"><i className="fa-solid fa-chart-pie"></i></div>
                <div className="info-text">
                  <strong>12 Preguntas</strong>
                  <span>distribuidas en 4 dimensiones</span>
                </div>
              </div>
              <div className="info-card solid-card">
                <div className="info-icon"><i className="fa-solid fa-stopwatch"></i></div>
                <div className="info-text">
                  <strong>5 min</strong>
                  <span>tiempo estimado</span>
                </div>
              </div>
              <div className="info-card solid-card">
                <div className="info-icon"><i className="fa-solid fa-shield-halved"></i></div>
                <div className="info-text">
                  <strong>Confidencial</strong>
                  <span>sus datos protegidos</span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Paso 2: Selección de Cuadro */}
        {currentStep === 2 && (
          <section className="selection-view" style={{ textAlign: 'center' }}>
             <div className="solid-card" style={{ padding: '40px', maxWidth: '650px', margin: '0 auto' }}>
                <h2 style={{ fontFamily: "'Playfair Display', serif", color: 'var(--crimson-800)', marginBottom: '10px' }}>Seleccione el Formulario</h2>
                <p style={{ color: 'var(--text-muted)', marginBottom: '30px' }}>Elija el cuadro de evaluación que desea completar en esta sesión.</p>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                  <button type="button" className="submit-btn" style={{ flexDirection: 'column', padding: '25px 20px', height: 'auto', background: 'var(--glass-white-lg)', color: 'var(--crimson-800)', border: '1px solid var(--glass-border-gold)', textAlign: 'center' }} onClick={() => startCuadro('7')}>
                    <span style={{ fontSize: '28px', marginBottom: '15px' }}><i className="fa-solid fa-scale-balanced"></i></span>
                    <h3 style={{ fontSize: '18px', margin: '0 0 8px' }}>Cuadro No. 7</h3>
                    <p style={{ fontSize: '12px', margin: 0, color: 'var(--text-secondary)' }}>Medición de Gobernanza</p>
                  </button>
                  <button type="button" className="submit-btn" style={{ flexDirection: 'column', padding: '25px 20px', height: 'auto', background: 'var(--glass-white-lg)', color: 'var(--crimson-800)', border: '1px solid var(--glass-border-gold)', textAlign: 'center' }} onClick={() => startCuadro('25')}>
                    <span style={{ fontSize: '28px', marginBottom: '15px' }}><i className="fa-solid fa-graduation-cap"></i></span>
                    <h3 style={{ fontSize: '18px', margin: '0 0 8px' }}>Cuadro No. 25</h3>
                    <p style={{ fontSize: '12px', margin: 0, color: 'var(--text-secondary)' }}>Recursos humanos en educación</p>
                  </button>
                  <button type="button" className="submit-btn" style={{ flexDirection: 'column', padding: '25px 20px', height: 'auto', background: 'var(--glass-white-lg)', color: 'var(--crimson-800)', border: '1px solid var(--glass-border-gold)', textAlign: 'center' }} onClick={() => startCuadro('29')}>
                    <span style={{ fontSize: '28px', marginBottom: '15px' }}><i className="fa-solid fa-volleyball"></i></span>
                    <h3 style={{ fontSize: '18px', margin: '0 0 8px' }}>Cuadro No. 29</h3>
                    <p style={{ fontSize: '12px', margin: 0, color: 'var(--text-secondary)' }}>Gestión y capacidades deportivas</p>
                  </button>
                  <button type="button" className="submit-btn" style={{ flexDirection: 'column', padding: '25px 20px', height: 'auto', background: 'var(--glass-white-lg)', color: 'var(--crimson-800)', border: '1px solid var(--glass-border-gold)', textAlign: 'center' }} onClick={() => startCuadro('39')}>
                    <span style={{ fontSize: '28px', marginBottom: '15px' }}><i className="fa-solid fa-mask"></i></span>
                    <h3 style={{ fontSize: '18px', margin: '0 0 8px' }}>Cuadro No. 39</h3>
                    <p style={{ fontSize: '12px', margin: 0, color: 'var(--text-secondary)' }}>Identidad Cultural y Turismo</p>
                  </button>
                </div>
             </div>
          </section>
        )}

        {/* Paso 3: Encuesta */}
        {currentStep === 3 && (
          <section className="encuesta-section">
            <div className="participante-banner-mini solid-card">
              <div className="p-avatar-mini"><i className="fa-solid fa-user"></i></div>
              <div className="p-info-mini">
                <span className="p-name-mini">{nombres} {apellidos}</span>
                <span className="p-sec-mini">{secretaria}</span>
              </div>
            </div>

            {selectedCuadro !== '39' && (
              <div className="instruction-card-mini solid-card">
                <div className="instruction-header-mini">
                  <div className="icon-circle-mini crimson"><i className="fa-solid fa-list-check"></i></div>
                  <strong>Instrucciones:</strong> Seleccione la frecuencia de cada situación.
                </div>
                <div className="scale-table-horizontal">
                  <div className="scale-item-mini scale-1">
                    <div className="scale-num-mini">1</div>
                    <span><strong>Nunca</strong> (No)</span>
                  </div>
                  <div className="scale-item-mini scale-2">
                    <div className="scale-num-mini">2</div>
                    <span><strong>A veces</strong> (Parcial)</span>
                  </div>
                  <div className="scale-item-mini scale-3">
                    <div className="scale-num-mini">3</div>
                    <span><strong>Siempre</strong> (Sí)</span>
                  </div>
                </div>
              </div>
            )}

            <div className="progress-container solid-card">
              <div className="progress-info">
                <span className="progress-label">Progreso de la Evaluación Integral</span>
                <span className="progress-count">{Object.keys(answers).length} / {getExpectedCount()} respuestas</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${(Object.keys(answers).length / getExpectedCount()) * 100}%` }}></div>
              </div>
              {/* Tabs removed to show questions sequentially by sections */}
            </div>

            <form onSubmit={handleSubmitSurvey} noValidate>
              
              {/* CUADRO 7: Gobernanza */}
              {surveyPage === 1 && (
                <>
                    <section className="dimension-section active-dim">
                      <div className="dimension-header">
                        <div className="dimension-number">01</div>
                        <h2 className="dimension-title">Transparencia</h2>
                        <p className="dimension-desc">Acceso y disponibilidad de información pública</p>
                      </div>
                      <div className="questions-grid">
                        <QuestionCard qId="q1" qNum="P1" label="Acceso a información" text="¿La institución pone a disposición del público información sobre su presupuesto y actividades?" answers={answers} onChange={handleAnswer} />
                        <QuestionCard qId="q2" qNum="P2" label="Actualización / Datos Abiertos" text="¿La institución carga la información al sistema de Transparencia Institucional?" answers={answers} onChange={handleAnswer} />
                        <QuestionCard qId="q3" qNum="P3" label="Disponibilidad de información" text="¿Los ciudadanos pueden acceder fácilmente a información sobre proyectos institucionales?" answers={answers} onChange={handleAnswer} />
                      </div>
                    </section>
                    
                    <section className="dimension-section active-dim">
                      <div className="dimension-header">
                        <div className="dimension-number">02</div>
                        <h2 className="dimension-title">Rendición de Cuentas</h2>
                        <p className="dimension-desc">Informes, decisiones y compromisos institucionales</p>
                      </div>
                      <div className="questions-grid">
                        <QuestionCard qId="q4" qNum="P4" label="Informes públicos" text="¿La institución presenta informes públicos sobre su gestión en el sistema SITPRECO?" answers={answers} onChange={handleAnswer} />
                        <QuestionCard qId="q5" qNum="P5" label="Explicación de decisiones" text="¿Las autoridades explican públicamente las decisiones que toman?" answers={answers} onChange={handleAnswer} />
                        <QuestionCard qId="q6" qNum="P6" label="Cumplimiento" text="¿La institución cumple los compromisos anunciados a la población?" answers={answers} onChange={handleAnswer} />
                      </div>
                    </section>
                    
                    <section className="dimension-section active-dim">
                      <div className="dimension-header">
                        <div className="dimension-number">03</div>
                        <h2 className="dimension-title">Participación Ciudadana</h2>
                        <p className="dimension-desc">Espacios y mecanismos de participación de la sociedad</p>
                      </div>
                      <div className="questions-grid">
                        <QuestionCard qId="q7" qNum="P7" label="Espacios de participación" text="¿La institución genera espacios para que los ciudadanos participen en decisiones públicas?" answers={answers} onChange={handleAnswer} />
                        <QuestionCard qId="q8" qNum="P8" label="Participación social" text="¿Los ciudadanos participan en reuniones o consultas institucionales?" answers={answers} onChange={handleAnswer} />
                        <QuestionCard qId="q9" qNum="P9" label="Influencia ciudadana" text="¿El Control Social participa activamente fomentando la transparencia?" answers={answers} onChange={handleAnswer} />
                      </div>
                    </section>
                    
                    <section className="dimension-section active-dim">
                      <div className="dimension-header">
                        <div className="dimension-number">04</div>
                        <h2 className="dimension-title">Planificación</h2>
                        <p className="dimension-desc">Cumplimiento, organización y seguimiento institucional</p>
                      </div>
                      <div className="questions-grid">
                        <QuestionCard qId="q10" qNum="P10" label="Cumplimiento de objetivos" text="¿Se cumplen los objetivos y las metas establecidas en los planes territoriales?" answers={answers} onChange={handleAnswer} />
                        <QuestionCard qId="q11" qNum="P11" label="Organización de programas" text="¿Los programas y proyectos institucionales siguen una planificación definida?" answers={answers} onChange={handleAnswer} />
                        <QuestionCard qId="q12" qNum="P12" label="Seguimiento y evaluación" text="¿Se realiza seguimiento y evaluación a los proyectos o programas?" answers={answers} onChange={handleAnswer} />
                      </div>
                      <div className="next-section-container" style={{ textAlign: 'right', marginTop: '20px' }}>
                        <button type="button" className="submit-btn" onClick={() => {window.scrollTo({top:0}); setSurveyPage(2)}}>Continuar a Educación <i className="fa-solid fa-arrow-right"></i></button>
                      </div>
                    </section>
                </>
              )}
              
              {/* CUADRO 25: Educación */}
              {surveyPage === 2 && (
                <section className="dimension-section active-dim">
                  <div className="dimension-header">
                    <h2 className="dimension-title">Cuadro No 25: Suficiencia de recursos humanos en educación</h2>
                  </div>
                  <div className="questions-grid">
                    <QuestionCard qId="e_q1" qNum="P1" label="Suficiencia de recursos humanos" text="¿Cuenta personal técnico y administrativo suficiente para la gestión y apoyo a los servicios educativos en su jurisdicción?" answers={answers} onChange={handleAnswer} />
                    <QuestionCard qId="e_q2" qNum="P2" label="Maestros suficientes" text="¿Cuenta con suficientes maestros para atender la demanda educativa en su jurisdicción?" answers={answers} onChange={handleAnswer} />
                  </div>
                  <div className="next-section-container" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '20px' }}>
                    <button type="button" className="submit-btn" onClick={() => {window.scrollTo({top:0}); setSurveyPage(1)}} style={{ background: '#64748b', borderColor: '#64748b', width: 'auto', padding: '12px 24px' }}><i className="fa-solid fa-arrow-left"></i> Atrás</button>
                    <button type="button" className="submit-btn" onClick={() => {window.scrollTo({top:0}); setSurveyPage(3)}} style={{ width: 'auto', padding: '12px 24px' }}>Continuar a Deportes <i className="fa-solid fa-arrow-right"></i></button>
                  </div>
                </section>
              )}

              {/* CUADRO 29: Deportes */}
              {surveyPage === 3 && (
                <section className="dimension-section active-dim">
                  <div className="dimension-header">
                    <h2 className="dimension-title">Cuadro No 29: Gestión y capacidades deportivas</h2>
                  </div>
                  <div className="questions-grid">
                    <QuestionCard qId="d_q1" qNum="P1" label="Instancia de gestión deportiva" text="¿La ETA cuenta con una unidad o responsable institucional de deportes?" answers={answers} onChange={handleAnswer} />
                    <QuestionCard qId="d_q2" qNum="P2" label="Programas deportivos" text="¿Existen programas deportivos en la ETA, para la población local?" answers={answers} onChange={handleAnswer} />
                    <QuestionCard qId="d_q3" qNum="P3" label="Infraestructura deportiva" text="¿La infraestructura deportiva de la ETA es suficiente, adecuada y accesible?" answers={answers} onChange={handleAnswer} />
                    <QuestionCard qId="d_q4" qNum="P4" label="Personal técnico / entrenadores" text="¿Cuenta con personal técnico y/o entrenadores capacitados para implementar programas deportivos?" answers={answers} onChange={handleAnswer} />
                  </div>
                  <div className="next-section-container" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '20px' }}>
                    <button type="button" className="submit-btn" onClick={() => {window.scrollTo({top:0}); setSurveyPage(2)}} style={{ background: '#64748b', borderColor: '#64748b', width: 'auto', padding: '12px 24px' }}><i className="fa-solid fa-arrow-left"></i> Atrás</button>
                    <button type="button" className="submit-btn" onClick={() => {window.scrollTo({top:0}); setSurveyPage(4)}} style={{ width: 'auto', padding: '12px 24px' }}>Continuar a Cultura <i className="fa-solid fa-arrow-right"></i></button>
                  </div>
                </section>
              )}

              {/* CUADRO 39: Cultura */}
              {surveyPage === 4 && (
                <section className="dimension-section active-dim">
                  <div className="dimension-header">
                    <h2 className="dimension-title">Cuadro No 39: Identidad Cultural y Potencial Turístico</h2>
                  </div>
                  <div className="questions-grid">
                    <ComplexQuestionCard qIdText="saberes_texto" qIdPot="saberes_pot" qNum="P1" label="Saberes y conocimientos ancestrales" text="¿Qué saberes o conocimientos ancestrales se practican en la ETA? Céntrese en los 3 más representativos." answers={answers} onChange={handleAnswer} />
                    <ComplexQuestionCard qIdText="costumbres_texto" qIdPot="costumbres_pot" qNum="P2" label="Costumbres y tradiciones" text="¿Qué costumbres, festividades y/o rituales se practican actualmente? Céntrese en los más representativos (hasta 5)." answers={answers} onChange={handleAnswer} />
                  </div>
                  
                  <div className="submit-zone" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <button type="button" className="submit-btn" onClick={() => {window.scrollTo({top:0}); setSurveyPage(3)}} style={{ background: '#64748b', borderColor: '#64748b', padding: '12px 24px', width: 'auto' }}><i className="fa-solid fa-arrow-left"></i> Atrás</button>
                      
                      <div style={{ textAlign: 'right', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px' }}>
                        <p className="submit-note" style={{ color: isFinished ? '#4caf7d' : '', margin: 0 }}>
                          {isFinished ? '✅ Todas las respuestas listas' : `Faltan ${getExpectedCount() - Object.keys(answers).length} respuestas`}
                        </p>
                        <button type="submit" className="submit-btn" disabled={!isFinished || isSubmitting} style={{ width: 'auto', padding: '15px 30px' }}>
                          <span className="btn-icon"><i className="fa-solid fa-paper-plane"></i></span>
                          <span>{isSubmitting ? 'Guardando...' : 'Finalizar Evaluación'}</span>
                        </button>
                      </div>
                    </div>
                    {submitError && <div style={{ color: 'var(--danger)', fontSize: '14px', textAlign: 'right', marginTop: '10px', fontWeight: 'bold' }}>{submitError}</div>}
                  </div>
                </section>
              )}
            </form>
          </section>
        )}

        {/* Paso 4: Resultados */}
        {currentStep === 4 && (
          <section className="results-section">
            <div className="solid-card success-card" style={{ padding: '40px', textAlign: 'center' }}>
              <div className="success-icon" style={{ fontSize: '40px', color: '#10b981', marginBottom: '15px' }}><i className="fa-solid fa-circle-check"></i></div>
              <h2 className="results-title" style={{ fontSize: '24px', marginBottom: '10px' }}>¡Evaluación completada con éxito!</h2>
              <p className="results-sub" style={{ color: 'var(--text-muted)' }}>Sus respuestas han sido registradas confidencialmente. Ya puede cerrar esta ventana.</p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
