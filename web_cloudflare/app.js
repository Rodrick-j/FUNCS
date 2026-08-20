// =============================================
// SISTEMA DE ENCUESTA — MEDICIÓN DE GOBERNANZA
// GAD Oruro | Supabase Integration
// =============================================

(function () {
  'use strict';

  // ── Credenciales Supabase ──────────────────
  const SUPABASE_URL  = 'https://ddqozkqmtubesukrckws.supabase.co';
  const SUPABASE_KEY  = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRkcW96a3FtdHViZXN1a3Jja3dzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODcwNDU3MjcsImV4cCI6MjEwMjYyMTcyN30.3vFU5WNndueIzx_1EEzV864am5nObUx417jMzSyG6iQ';

  let supabaseClient = null;

  // Inicializar cliente Supabase si está disponible
  function initSupabase() {
    try {
      if (typeof window.supabase !== 'undefined') {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        console.log('✅ Supabase conectado');
      } else {
        console.warn('⚠️ Supabase SDK no disponible — modo sin conexión');
      }
    } catch (e) {
      console.error('Error inicializando Supabase:', e);
    }
  }

  // ── Estado de la app ───────────────────────
  const state = {
    registroId: null,   // UUID del registro guardado en Supabase
    nombre: '',
    secretaria: '',
    cargo: '',
    currentStep: 1,     // 1=registro, 2=encuesta, 3=resultados
    answers: {},
  };

  const DIMENSIONS = [
    { name: 'Transparencia',           questions: ['q1','q2','q3']  },
    { name: 'Rendición de cuentas',    questions: ['q4','q5','q6']  },
    { name: 'Participación ciudadana', questions: ['q7','q8','q9']  },
    { name: 'Planificación',           questions: ['q10','q11','q12'] },
  ];
  const TOTAL_QUESTIONS = 12;
  const MAX_SCORE = 36;
  const MIN_SCORE = 12;

  // ── Helpers ────────────────────────────────
  function $(id) { return document.getElementById(id); }

  function setStep(n) {
    state.currentStep = n;
    // Lock/unlock body scroll
    document.body.classList.toggle('registro-view', n === 1);
    // Secciones
    $('registroSection').classList.toggle('hidden',  n !== 1);
    $('encuestaSection').classList.toggle('hidden',  n !== 2);
    $('resultsSection').classList.toggle('hidden',   n !== 3);

    // Step tracker dots
    [1,2,3].forEach(i => {
      const dot = $('step-dot-' + i);
      dot.classList.remove('active','done');
      if (i < n)  dot.classList.add('done');
      if (i === n) dot.classList.add('active');
    });
    // Step lines
    [1,2].forEach(i => {
      const line = $('step-line-' + i);
      line && line.classList.toggle('done', i < n);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function getInitials(nombre) {
    return nombre.trim().split(' ')
      .slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '??';
  }

  // ── Custom Select Logic ────────────────────
  function initCustomSelect() {
    const wrapper = $('customSecretariaSelect');
    const trigger = wrapper?.querySelector('.custom-select-trigger');
    const textEl = $('customSelectText');
    const hiddenInput = $('selectSecretaria');
    const options = wrapper?.querySelectorAll('.custom-option');
    if (!wrapper || !trigger || !hiddenInput) return;

    // Toggle dropdown
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      wrapper.classList.toggle('open');
    });

    // Handle option click
    options.forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        options.forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        
        const value = opt.getAttribute('data-value');
        hiddenInput.value = value;
        textEl.textContent = opt.textContent;
        textEl.classList.remove('placeholder');
        
        // Trigger change for validation if needed
        hiddenInput.dispatchEvent(new Event('change'));
        
        wrapper.classList.remove('open');
      });
    });

    // Close on click outside
    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) {
        wrapper.classList.remove('open');
      }
    });
  }

  // ── PASO 1: Registro ───────────────────────
  function initRegistroForm() {
    const form = $('registroForm');
    if (!form) return;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!validateRegistro()) return;

      const nombre     = $('inputNombre').value.trim();
      const secretaria = $('selectSecretaria').value;
      const cargo      = $('inputCargo').value.trim();

      state.nombre     = nombre;
      state.secretaria = secretaria;
      state.cargo      = cargo;

      // Loading state
      const btn = $('registroBtn');
      const txt = $('registroBtnText');
      btn.disabled = true;
      txt.textContent = 'Guardando registro…';

      // Guardar en Supabase
      let savedOk = false;
      if (supabaseClient) {
        try {
          // Generate UUID client-side to avoid RLS SELECT restrictions
          const newId = (typeof crypto !== 'undefined' && crypto.randomUUID) 
            ? crypto.randomUUID() 
            : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
                var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
                return v.toString(16);
              });

          const { error } = await supabaseClient
            .from('registros')
            .insert([{ id: newId, nombre, secretaria, cargo: cargo || null }]);

          if (error) throw error;
          state.registroId = newId;
          savedOk = true;
          console.log('✅ Registro guardado:', newId);
        } catch (err) {
          console.error('Error guardando registro:', err);
          $('dbErrorMsg').classList.remove('hidden');
        }
      } else {
        $('dbErrorMsg').classList.remove('hidden');
      }

      btn.disabled = false;
      txt.textContent = 'Comenzar Encuesta';

      // Actualizar banner
      $('pName').textContent = nombre;
      $('pSec').textContent  = secretaria;
      $('pAvatar').textContent = getInitials(nombre);

      setStep(2);
    });
  }

  function validateRegistro() {
    // Validación
    let valid = true;
    const nombre     = $('inputNombre').value.trim();
    const secretaria = $('selectSecretaria').value;
    const cargo      = $('inputCargo').value.trim();

    const nameWords = nombre.split(/\s+/);
    if (!nombre || nombre.length < 5 || nameWords.length < 2) {
      showFieldError('errorNombre', 'Por favor ingrese su nombre y apellido reales completos');
      $('inputNombre').classList.add('input-error');
      valid = false;
    } else {
      clearFieldError('errorNombre');
      $('inputNombre').classList.remove('input-error');
    }

    if (!secretaria) {
      showFieldError('errorSecretaria', 'Por favor seleccione su secretaría');
      $('selectSecretaria').classList.add('input-error');
      valid = false;
    } else {
      clearFieldError('errorSecretaria');
      $('selectSecretaria').classList.remove('input-error');
    }

    if (!cargo || cargo.length < 3) {
      showFieldError('errorCargo', 'El cargo es obligatorio y debe ser real');
      $('inputCargo').classList.add('input-error');
      valid = false;
    } else {
      clearFieldError('errorCargo');
      $('inputCargo').classList.remove('input-error');
    }

    return valid;
  }

  function showFieldError(id, msg) {
    const el = $(id);
    if (el) { el.textContent = msg; el.style.display = 'block'; }
  }
  function clearFieldError(id) {
    const el = $(id);
    if (el) { el.textContent = ''; el.style.display = 'none'; }
  }

  // Cambiar participante
  function initChangeParticipant() {
    const btn = $('pChangeBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (confirm('¿Desea cambiar de participante? Se perderán las respuestas actuales.')) {
        resetSurveyAnswers();
        setStep(1);
      }
    });
  }

  // ── PASO 2: Encuesta ───────────────────────
  function getAnsweredCount() {
    return Object.keys(state.answers).length;
  }

  function getDimensionScore(dimIndex) {
    return DIMENSIONS[dimIndex].questions
      .reduce((sum, q) => sum + (state.answers[q] || 0), 0);
  }

  function getTotalScore() {
    return Object.values(state.answers).reduce((a, b) => a + b, 0);
  }

  function updateProgress() {
    const count = getAnsweredCount();
    const pct   = (count / TOTAL_QUESTIONS) * 100;

    $('progressFill').style.width  = pct + '%';
    $('progressCount').textContent = count + ' / ' + TOTAL_QUESTIONS + ' preguntas';

    DIMENSIONS.forEach((dim, i) => {
      const dot  = document.querySelector('[data-dim="' + i + '"]');
      const done = dim.questions.every(q => state.answers[q]);
      if (dot) {
        dot.classList.toggle('done',   done);
      }
      const nextBtn = $('next-btn-' + i);
      if (nextBtn) {
        nextBtn.disabled = !done;
      }

      const badge    = $('score-dim-' + i);
      const answered = dim.questions.filter(q => state.answers[q]).length;
      if (badge) badge.textContent = answered === 0 ? '— pts' : getDimensionScore(i) + ' / 9 pts';
    });

    const submitBtn  = $('submitBtn');
    const submitNote = $('submitNote');
    if (count === TOTAL_QUESTIONS) {
      submitBtn.disabled = false;
      submitNote.textContent = '✅ Todas las preguntas respondidas';
      submitNote.style.color = '#4caf7d';
    } else {
      submitBtn.disabled = true;
      const rem = TOTAL_QUESTIONS - count;
      submitNote.textContent = `Faltan ${rem} pregunta${rem !== 1 ? 's' : ''} por responder`;
      submitNote.style.color = '';
    }
  }

  function handleOptionChange(qName, value) {
    state.answers[qName] = parseInt(value, 10);
    const card = $(qName + '-card');
    if (card) card.classList.add('answered');
    const ind  = $(qName + '-ind');
    if (ind)  ind.classList.add('answered');
    updateProgress();
  }

  function registerRadioListeners() {
    for (let i = 1; i <= TOTAL_QUESTIONS; i++) {
      const name   = 'q' + i;
      const radios = document.querySelectorAll('input[name="' + name + '"]');
      radios.forEach(radio => {
        radio.addEventListener('change', function () {
          if (this.checked) {
            handleOptionChange(name, this.value);
            
            // Actualizar botones de progreso manual
            const currentDim = DIMENSIONS[currentDimensionIndex];
            const allAnsweredInDim = currentDim.questions.every(q => state.answers[q]);
            
            // Ya no hay auto-advance, dependemos de que el usuario haga clic
            // en el botón de Siguiente (que se habilita en updateProgress)
            // o en el de Finalizar.
          }
        });
      });
    }
  }

  let currentDimensionIndex = 0;
  function showDimension(index) {
    currentDimensionIndex = index;
    const sections = document.querySelectorAll('.dimension-section');
    sections.forEach((sec, i) => {
      sec.classList.toggle('active-dim', i === index);
    });

    const dots = document.querySelectorAll('.dim-dot');
    dots.forEach((dot, i) => {
      dot.classList.toggle('current-tab', i === index);
    });

    const submitZone = document.querySelector('.submit-zone');
    if (submitZone) {
      submitZone.style.display = (index === 3) ? 'flex' : 'none';
    }
  }

  function initDimensionTabs() {
    const form = document.getElementById('surveyForm');
    const sections = document.querySelectorAll('.dimension-section');
    sections.forEach((sec, i) => {
      if (i < 3) {
        const btnContainer = document.createElement('div');
        btnContainer.className = 'next-section-container';
        btnContainer.innerHTML = `<button type="button" class="next-section-btn" disabled id="next-btn-${i}">Continuar a la siguiente sección <i class="fa-solid fa-arrow-right"></i></button>`;
        sec.appendChild(btnContainer);

        btnContainer.querySelector('button').addEventListener('click', () => {
          showDimension(i + 1);
          const prog = $('progressContainer');
          if (prog) {
            const y = prog.getBoundingClientRect().top + window.pageYOffset - 10;
            window.scrollTo({ top: y, behavior: 'smooth' });
          }
        });
      }
    });

    const dots = document.querySelectorAll('.dim-dot');
    dots.forEach((dot, i) => {
      dot.addEventListener('click', () => {
        showDimension(i);
        const prog = $('progressContainer');
        if (prog) {
          const y = prog.getBoundingClientRect().top + window.pageYOffset - 10;
          window.scrollTo({ top: y, behavior: 'smooth' });
        }
      });
    });
    showDimension(0);
  }

  // ── PASO 3: Resultados ─────────────────────
  async function showResults() {
    const total = getTotalScore();

    // Guardar en Supabase
    if (supabaseClient) {
      try {
        const payload = {
          registro_id:     state.registroId || null,
          q1:  state.answers.q1,  q2:  state.answers.q2,  q3:  state.answers.q3,
          q4:  state.answers.q4,  q5:  state.answers.q5,  q6:  state.answers.q6,
          q7:  state.answers.q7,  q8:  state.answers.q8,  q9:  state.answers.q9,
          q10: state.answers.q10, q11: state.answers.q11, q12: state.answers.q12,
          puntaje_total:    total,
          nivel_gobernanza: total >= 29 ? 'Alta' : total >= 21 ? 'Media' : 'Baja',
        };
        const { error } = await supabaseClient.from('respuestas').insert([payload]);
        if (error) throw error;
        console.log('✅ Respuestas guardadas');
        localStorage.setItem('encuesta_completada', 'true');
        document.cookie = "enc_completada=true; max-age=31536000; path=/";
      } catch (err) {
        console.error('Error guardando respuestas:', err);
      }
    }

    setStep(3);
    
    setTimeout(() => {
      window.location.reload();
    }, 6000);
  }

  // ── Reset ──────────────────────────────────
  function resetSurveyAnswers() {
    Object.keys(state.answers).forEach(k => delete state.answers[k]);
    document.querySelectorAll('input[type="radio"]').forEach(r => r.checked = false);
    document.querySelectorAll('.question-card').forEach(c => c.classList.remove('answered'));
    document.querySelectorAll('.q-indicator').forEach(i => i.classList.remove('answered'));
    updateProgress();
    showDimension(0);
  }

  function fullReset() {
    state.registroId = null;
    state.nombre     = '';
    state.secretaria = '';
    state.cargo      = '';

    $('inputNombre').value      = '';
    
    // Reset Custom Select
    const hiddenInput = $('selectSecretaria');
    const textEl = $('customSelectText');
    if (hiddenInput) hiddenInput.value = '';
    if (textEl) {
      textEl.textContent = '— Seleccione su secretaría —';
      textEl.classList.add('placeholder');
    }
    document.querySelectorAll('.custom-option').forEach(o => o.classList.remove('selected'));
    
    $('inputCargo').value       = '';
    $('dbErrorMsg').classList.add('hidden');

    resetSurveyAnswers();

    // Reset resultados UI
    // (Ya no hay interfaz visual de resultados aquí, solo pasamos al paso 1)

    setStep(1);
  }

  // ── Partículas ─────────────────────────────
  function initParticles() {
    const c = $('particles');
    if (!c) return;
    for (let i = 0; i < 28; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.cssText = `
        left: ${Math.random()*100}vw;
        animation-duration: ${8 + Math.random()*14}s;
        animation-delay: ${Math.random()*12}s;
        width: ${2 + Math.random()*3}px;
        height: ${2 + Math.random()*3}px;
      `;
      c.appendChild(p);
    }
  }

  // ── Scroll al primer sin respuesta ─────────
  function scrollToFirstUnanswered() {
    for (let i = 1; i <= TOTAL_QUESTIONS; i++) {
      const name = 'q' + i;
      if (!state.answers[name]) {
        const card = $(name + '-card');
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.style.borderColor = 'rgba(255,184,67,0.7)';
          card.style.boxShadow   = '0 0 24px rgba(255,184,67,0.25)';
          setTimeout(() => { card.style.borderColor=''; card.style.boxShadow=''; }, 2200);
        }
        break;
      }
    }
  }

  // ── INIT ───────────────────────────────────
  function init() {
    // Mortal Security Block
    if (localStorage.getItem('encuesta_completada') === 'true' || document.cookie.includes('enc_completada=true')) {
      const registroForm = document.getElementById('registroForm');
      if (registroForm) {
        registroForm.innerHTML = `
          <div style="text-align:center; padding: 40px 20px;">
            <div style="width: 70px; height: 70px; border-radius: 50%; background: linear-gradient(135deg, var(--crimson-500), var(--crimson-700)); color: white; display:flex; align-items:center; justify-content:center; font-size: 30px; margin: 0 auto 24px; box-shadow: 0 10px 20px rgba(185,28,44,0.3);">
              <i class="fa-solid fa-lock"></i>
            </div>
            <h2 style="font-family:'Playfair Display',serif; color:var(--crimson-800); font-size:26px; margin-bottom:12px; font-weight:800;">Participación Registrada</h2>
            <p style="color:var(--text-secondary); font-size:15px; line-height:1.6;">Agradecemos su tiempo. Su evaluación ya ha sido enviada con éxito desde este dispositivo. Por motivos de seguridad implacable y confidencialidad, el acceso ha sido bloqueado para envíos múltiples.</p>
          </div>
        `;
      }
      return;
    }

    // Lock scroll on initial registration view
    document.body.classList.add('registro-view');
    initParticles();
    initSupabase();


    initCustomSelect();
    initRegistroForm();
    initChangeParticipant();
    registerRadioListeners();
    initDimensionTabs();

    // Force uppercase and no numbers on text inputs
    const inputNombre = $('inputNombre');
    const inputCargo = $('inputCargo');
    const filterInput = (e) => {
      e.target.value = e.target.value.replace(/[0-9]/g, '').toUpperCase();
    };
    if (inputNombre) inputNombre.addEventListener('input', filterInput);
    if (inputCargo) inputCargo.addEventListener('input', filterInput);

    // Submit encuesta
    const form = $('surveyForm');
    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (getAnsweredCount() < TOTAL_QUESTIONS) {
          scrollToFirstUnanswered();
          return;
        }
        const btn = $('submitBtn');
        const txt = $('submitBtnText');
        btn.disabled = true;
        txt.textContent = 'Enviando respuestas…';
        await showResults();
        btn.disabled = false;
        txt.textContent = 'Finalizar Evaluación';
      });
    }

    updateProgress();
    setStep(1);
  }

  document.addEventListener('DOMContentLoaded', init);

})();
