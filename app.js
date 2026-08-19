/* ==========================================================================
   E-Learning Awareness SMI BPSDMP — Application Logic
   Terintegrasi ISO 9001:2015 | ISO 37001:2025 | ISO 21001:2025
   ========================================================================== */

const STORAGE_KEY = "smi_bpsdmp_state_v2";
const CERT_REGISTRY_KEY = "smi_bpsdmp_cert_registry_v1"; // simulasi registry nomor sertifikat unik
const PASSING_COUNT = 23; // dari 30 soal (>=75%)
const TOTAL_EXAM_QUESTIONS = 30;
const BULAN_ID = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const MODULE_TABS = ["materi","infografis","benarkeliru","skenario","kc","rangkuman"];
const MODULE_TAB_LABELS = {
  materi: "Materi", infografis: "Infografis", benarkeliru: "Benar/Keliru",
  skenario: "Skenario", kc: "Knowledge Check", rangkuman: "Rangkuman"
};

/* ---------------------------- STATE ---------------------------- */
function emptyModuleProgress(){
  return {
    status: "belum", // belum | sedang | selesai
    tabsCompleted: { materi:false, infografis:false, benarkeliru:false, skenario:false, kc:false, rangkuman:false },
    tfAnswers: {},        // index -> boolean (jawaban benar/salah yang dipilih peserta)
    scenarioAnswered: false,
    kcAnswers: {}          // qIndex -> optionIndex
  };
}

function defaultState(){
  const moduleProgress = {};
  MODULES.forEach(m => { moduleProgress[m.id] = emptyModuleProgress(); });
  return {
    participant: null, // {name, nameUpper, startedAt, consent:true}
    onboardingSeen: false,
    moduleProgress,
    lastModuleId: null,
    exam: {
      currentAttempt: null, // {questionIds:[], answers:{}, startedAt}
      attempts: [] // {date, correctCount, score, passed, categoryBreakdown}
    },
    certificate: null // {number, dateStr, isoDate, issuedAt}
  };
}

let STATE = loadState();

function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return defaultState();
    const parsed = JSON.parse(raw);
    // migrasi ringan bila modul bertambah / struktur progress berubah
    const base = defaultState();
    const mergedModuleProgress = Object.assign({}, base.moduleProgress);
    MODULES.forEach(m=>{
      const incoming = parsed.moduleProgress && parsed.moduleProgress[m.id];
      if(incoming && incoming.tabsCompleted){
        mergedModuleProgress[m.id] = Object.assign(emptyModuleProgress(), incoming, {
          tabsCompleted: Object.assign({materi:false,infografis:false,benarkeliru:false,skenario:false,kc:false,rangkuman:false}, incoming.tabsCompleted)
        });
      }
    });
    return Object.assign(base, parsed, { moduleProgress: mergedModuleProgress });
  }catch(e){
    console.error("Gagal memuat state, menggunakan default.", e);
    return defaultState();
  }
}

function saveState(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE));
}

/* ---------------------------- HELPERS ---------------------------- */
function toUpper(str){ return (str || "").toUpperCase().trim().replace(/\s+/g," "); }

function tabsDoneCount(prog){
  return MODULE_TABS.filter(t => prog.tabsCompleted[t]).length;
}
function moduleTabTotal(){ return MODULE_TABS.length; }

function completedModulesCount(){
  return MODULES.filter(m => STATE.moduleProgress[m.id]?.status === "selesai").length;
}
function progressPercent(){
  return Math.round((completedModulesCount() / MODULES.length) * 100);
}
function allModulesComplete(){
  return completedModulesCount() === MODULES.length;
}
function formatTanggalIndonesia(d){
  return `${d.getDate()} ${BULAN_ID[d.getMonth()]} ${d.getFullYear()}`;
}
function escapeHtml(s){
  return (s||"").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

/* ---------------------------- CERT NUMBER GENERATOR ---------------------------- */
function loadCertRegistry(){
  try{ return JSON.parse(localStorage.getItem(CERT_REGISTRY_KEY)) || []; }catch(e){ return []; }
}
function saveCertRegistry(reg){ localStorage.setItem(CERT_REGISTRY_KEY, JSON.stringify(reg)); }

function generateCertNumber(year){
  const registry = loadCertRegistry();
  let num, attempts = 0;
  do{
    num = Math.floor(10000 + Math.random()*90000); // 5 digit
    attempts++;
  } while(registry.includes(`${year}-${num}`) && attempts < 500);
  registry.push(`${year}-${num}`);
  saveCertRegistry(registry);
  return `SMI-BPSDMP-${year}-${String(num).padStart(5,"0")}`;
}

/* ============================================================
   ROUTER
   ============================================================ */
const APP_EL = document.getElementById("app");

function route(){
  if(!STATE.participant){
    if(!STATE.onboardingSeen){
      renderInstructions();
    } else {
      renderNameForm();
    }
    return;
  }
  const hash = location.hash.replace("#/","") || "dashboard";
  const [screen, param] = hash.split("/");
  if(screen === "modul" && param){
    renderModule(parseInt(param,10));
  } else if(screen === "ujian"){
    renderExam();
  } else if(screen === "hasil"){
    renderResult();
  } else if(screen === "sertifikat"){
    renderCertificate();
  } else {
    renderDashboard();
  }
  window.scrollTo({top:0, behavior:"instant"});
}
window.addEventListener("hashchange", route);

function goTo(hash){ location.hash = "/" + hash; }

/* ============================================================
   TOPBAR (shared)
   ============================================================ */
function topbarHtml(){
  if(!STATE.participant) return "";
  return `
  <div class="topbar">
    <div class="container topbar-inner">
      <div class="brand" style="cursor:pointer" onclick="goTo('dashboard')">
        <div class="brand-badge">SMI</div>
        <div class="brand-text">
          <div class="t1">BPSDMP · Kemendag RI</div>
          <div class="t2">Awareness Sistem Manajemen Terintegrasi</div>
        </div>
      </div>
      <div class="topbar-user">
        <span class="pill">👤 ${escapeHtml(STATE.participant.nameUpper)}</span>
        <span class="pill">${progressPercent()}%</span>
      </div>
    </div>
  </div>
  <div class="gold-line"></div>`;
}

/* ============================================================
   PETUNJUK PENGGUNAAN (ONBOARDING)
   ============================================================ */
function renderInstructions(){
  APP_EL.innerHTML = `
  <div class="hero-wrap">
    <div class="hero-card" style="max-width:680px;">
      <div class="hero-top">
        <div class="hero-kop">Kementerian Perdagangan RI · BPSDMP</div>
        <div class="hero-title" style="font-size:24px;">PETUNJUK PENGGUNAAN</div>
        <div class="hero-sub">Awareness Sistem Manajemen Terintegrasi BPSDMP</div>
      </div>
      <div class="hero-body">
        <p style="font-size:14.5px;line-height:1.7;color:var(--navy-900);margin-top:0;">
          Sebelum memulai, silakan pahami alur pembelajaran berikut agar proses belajar dan
          penerbitan sertifikat berjalan lancar:
        </p>
        <div class="instr-steps">
          <div class="instr-step"><div class="instr-num">1</div><div><b>Isi Nama Lengkap</b><p>Masukkan nama lengkap Anda. Nama ini akan digunakan pada dashboard, hasil ujian, dan dicetak pada sertifikat kelulusan.</p></div></div>
          <div class="instr-step"><div class="instr-num">2</div><div><b>Pelajari 10 Modul</b><p>Pelajari seluruh 10 modul secara berurutan, mencakup ISO 9001:2015, ISO 37001:2025, dan ISO 21001:2025 yang terintegrasi.</p></div></div>
          <div class="instr-step"><div class="instr-num">3</div><div><b>Selesaikan Seluruh Aktivitas Modul</b><p>Setiap modul memiliki 6 bagian wajib: Materi, Infografis, Benar/Keliru, Skenario Interaktif, Knowledge Check, dan Rangkuman. Modul baru berstatus SELESAI setelah seluruh bagian dibuka/dikerjakan.</p></div></div>
          <div class="instr-step"><div class="instr-num">4</div><div><b>Ikuti Ujian Akhir</b><p>Ujian akhir (30 soal acak) hanya terbuka setelah seluruh 10 modul berstatus SELESAI. Nilai kelulusan minimal 75 (minimal 23 dari 30 soal benar).</p></div></div>
          <div class="instr-step"><div class="instr-num">5</div><div><b>Dinyatakan Lulus</b><p>Jika belum lulus, Anda dapat mempelajari kembali materi dan mengulang ujian. Sertifikat hanya diterbitkan setelah dinyatakan LULUS.</p></div></div>
          <div class="instr-step"><div class="instr-num">6</div><div><b>Unduh Sertifikat</b><p>Setelah lulus, sertifikat otomatis diterbitkan dengan nama, tanggal kelulusan, dan nomor sertifikat unik — siap diunduh dalam format PDF dua halaman.</p></div></div>
        </div>
        <div class="hero-actions">
          <button id="instrContinueBtn" class="btn btn-gold btn-block">SAYA MENGERTI, LANJUTKAN</button>
        </div>
      </div>
    </div>
  </div>`;
  document.getElementById("instrContinueBtn").addEventListener("click", () => {
    STATE.onboardingSeen = true;
    saveState();
    route();
  });
}

/* ============================================================
   FORM NAMA PESERTA
   ============================================================ */
function renderNameForm(){
  APP_EL.innerHTML = `
  <div class="hero-wrap">
    <div class="hero-card">
      <div class="hero-top">
        <div class="hero-kop">Kementerian Perdagangan RI · BPSDMP</div>
        <div class="hero-title">AWARENESS<br/>SISTEM MANAJEMEN TERINTEGRASI</div>
        <div class="hero-sub">SELAMAT DATANG DI PROGRAM PEMBELAJARAN SMI BPSDMP</div>
        <div class="iso-badges">
          <span class="iso-badge">ISO 9001:2015</span>
          <span class="iso-badge">ISO 37001:2025</span>
          <span class="iso-badge">ISO 21001:2025</span>
        </div>
      </div>
      <div class="hero-body">
        <label class="field-label" for="nameInput">Nama Lengkap Peserta</label>
        <input id="nameInput" class="name-input" type="text" placeholder="MASUKKAN NAMA LENGKAP" autocomplete="off" />
        <div class="name-hint">Nama akan otomatis tersimpan dalam huruf kapital dan digunakan pada dashboard, hasil ujian, serta sertifikat kelulusan.</div>

        <label class="consent-row">
          <input type="checkbox" id="consentCheck" />
          <span>Saya menyatakan bahwa nama yang saya masukkan di atas adalah nama lengkap yang <b>benar dan akan dicetak pada sertifikat kelulusan</b>. Saya bertanggung jawab atas kebenaran nama tersebut.</span>
        </label>

        <div class="hero-actions">
          <button id="startBtn" class="btn btn-gold btn-block" disabled>MULAI PEMBELAJARAN</button>
        </div>
        <div class="hero-note">
          Program terdiri dari 10 modul microlearning dan ujian akhir 30 soal dengan batas kelulusan minimal 75. Progres Anda akan tersimpan otomatis di perangkat ini.
          <br/><a href="#" id="backToInstr" style="color:var(--navy-700);font-weight:600;">⟵ Lihat kembali petunjuk penggunaan</a>
        </div>
      </div>
    </div>
  </div>`;

  const input = document.getElementById("nameInput");
  const btn = document.getElementById("startBtn");
  const consent = document.getElementById("consentCheck");

  function refreshBtn(){
    const upper = toUpper(input.value);
    btn.disabled = !(upper.trim().length >= 3 && consent.checked);
  }
  input.addEventListener("input", () => {
    const upper = toUpper(input.value);
    const caret = input.selectionStart;
    input.value = upper;
    input.setSelectionRange(caret, caret);
    refreshBtn();
  });
  input.addEventListener("keydown", (e) => { if(e.key === "Enter" && !btn.disabled) btn.click(); });
  consent.addEventListener("change", refreshBtn);
  document.getElementById("backToInstr").addEventListener("click", (e)=>{
    e.preventDefault();
    STATE.onboardingSeen = false;
    saveState();
    route();
  });

  btn.addEventListener("click", () => {
    const nameUpper = toUpper(input.value);
    if(nameUpper.trim().length < 3 || !consent.checked) return;
    STATE.participant = { name: nameUpper, nameUpper, startedAt: new Date().toISOString(), consent: true };
    saveState();
    goTo("dashboard");
    route();
  });
  input.focus();
}

/* ============================================================
   DASHBOARD
   ============================================================ */
function statusLabel(status){
  return status === "selesai" ? "SELESAI" : status === "sedang" ? "SEDANG DIPELAJARI" : "BELUM DIMULAI";
}
function statusClass(status){
  return status === "selesai" ? "status-selesai" : status === "sedang" ? "status-sedang" : "status-belum";
}

function renderDashboard(){
  const pct = progressPercent();
  const examUnlocked = allModulesComplete();
  const passedRecord = STATE.exam.attempts.find(a => a.passed);
  const lastModule = STATE.lastModuleId ? MODULES.find(m=>m.id===STATE.lastModuleId) : null;

  const moduleCards = MODULES.map(m => {
    const prog = STATE.moduleProgress[m.id];
    const done = tabsDoneCount(prog);
    const total = moduleTabTotal();
    return `
    <div class="module-card" onclick="goTo('modul/${m.id}')">
      <div class="module-card-top">
        <div class="module-num">${m.id}</div>
        <div>
          <h3>${escapeHtml(m.title)}</h3>
          ${m.clause ? `<div class="module-clause">${m.clause}</div>` : `<div class="module-clause">${escapeHtml(m.subtitle)}</div>`}
        </div>
      </div>
      <div class="module-mini-progress">
        <div class="module-mini-track"><div class="module-mini-fill" style="width:${Math.round(done/total*100)}%"></div></div>
        <span>${done}/${total} bagian</span>
      </div>
      <span class="status-badge ${statusClass(prog.status)}">${statusLabel(prog.status)}</span>
    </div>`;
  }).join("");

  APP_EL.innerHTML = `
    ${topbarHtml()}
    <div class="page">
      <div class="container">
        <div class="dash-header">
          <h1>AWARENESS SISTEM MANAJEMEN TERINTEGRASI</h1>
          <div class="dash-sub">ISO 9001:2015 &nbsp;|&nbsp; ISO 37001:2025 &nbsp;|&nbsp; ISO 21001:2025 &nbsp;·&nbsp; Nama Peserta: ${escapeHtml(STATE.participant.nameUpper)}</div>
          <div class="progress-row">
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div class="progress-label">PROGRES PEMBELAJARAN: ${pct}%</div>
            ${lastModule ? `<button class="btn btn-gold btn-sm" onclick="goTo('modul/${lastModule.id}')">LANJUTKAN PEMBELAJARAN</button>` : ""}
          </div>
        </div>

        <div class="section-title">10 Modul Pembelajaran</div>
        <div class="module-grid">${moduleCards}</div>

        <div class="section-title">Ujian Akhir</div>
        ${examUnlocked ? `
        <div class="exam-card">
          <div>
            <h3>UJIAN AKHIR AWARENESS SMI</h3>
            <p>30 soal acak dari bank soal terintegrasi. Nilai minimal kelulusan: 75. Anda dapat mengulang ujian bila belum lulus.</p>
          </div>
          <button class="btn btn-gold" onclick="startExam()">${passedRecord ? "ULANGI UJIAN" : "MULAI UJIAN AKHIR"}</button>
        </div>` : `
        <div class="exam-card locked">
          <div>
            <h3>🔒 UJIAN AKHIR AWARENESS SMI</h3>
            <p>Selesaikan seluruh 10 modul terlebih dahulu untuk membuka ujian akhir. Modul selesai: ${completedModulesCount()}/10.</p>
          </div>
          <button class="btn btn-ghost" disabled>TERKUNCI</button>
        </div>`}

        ${passedRecord ? `
        <div class="section-title">Sertifikat</div>
        <div class="cert-card">
          <div>
            <h3>🏆 SERTIFIKAT KELULUSAN</h3>
            <p>Selamat! Anda telah dinyatakan LULUS dengan nilai ${passedRecord.score.toFixed(2)}. Nomor: ${STATE.certificate ? STATE.certificate.number : "-"}</p>
          </div>
          <button class="btn btn-primary" onclick="goTo('sertifikat')">LIHAT SERTIFIKAT</button>
        </div>` : ""}
      </div>
    </div>
    <footer class="app-footer">E-Learning Awareness SMI BPSDMP — Draft pengembangan, untuk direview Tim SMI/FKAP sebelum dipublikasikan resmi.</footer>
  `;
}

/* ============================================================
   MODULE VIEW
   ============================================================ */
let currentModuleTab = "materi";

function renderModule(id){
  const m = MODULES.find(x => x.id === id);
  if(!m){ goTo("dashboard"); return; }
  STATE.lastModuleId = id;
  const prog = STATE.moduleProgress[id];
  if(prog.status === "belum") prog.status = "sedang";
  saveState();
  currentModuleTab = "materi";
  paintModule(m, prog);
}

function paintModule(m, prog){
  const idx = MODULES.findIndex(x=>x.id===m.id);
  const prevM = MODULES[idx-1];
  const nextM = MODULES[idx+1];
  const done = tabsDoneCount(prog);
  const total = moduleTabTotal();
  const moduleComplete = prog.status === "selesai";

  const tabs = MODULE_TABS.map((key,i) => ({ key, label: `${i+1}. ${MODULE_TAB_LABELS[key]}` }));
  const tabNav = tabs.map(t => {
    const isDone = prog.tabsCompleted[t.key];
    return `<button class="screen-tab ${currentModuleTab===t.key?'active':''} ${isDone?'done':''}" onclick="switchModuleTab('${t.key}')">${t.label}</button>`;
  }).join("");

  APP_EL.innerHTML = `
    ${topbarHtml()}
    <div class="page">
      <div class="container">
        <div class="module-header">
          <div class="kicker">Modul ${m.id} dari ${MODULES.length}${m.clause ? " · " + m.clause : ""}</div>
          <h1>${escapeHtml(m.title)}</h1>
          <div class="sub">${escapeHtml(m.subtitle)}</div>
          <div class="module-progress-row">
            <div class="module-mini-track" style="flex:1;max-width:260px;"><div class="module-mini-fill" style="width:${Math.round(done/total*100)}%"></div></div>
            <span class="module-progress-text">${done}/${total} bagian selesai</span>
            ${moduleComplete ? `<span class="status-badge status-selesai">✓ MODUL SELESAI</span>` : ""}
          </div>
        </div>
        <div class="screen-nav">${tabNav}</div>
        <div id="moduleBody"></div>
        <div class="nav-buttons">
          <button class="btn btn-outline" onclick="goTo('dashboard')">⟵ Kembali ke Dashboard</button>
          <div style="display:flex;gap:10px;">
            ${prevM ? `<button class="btn btn-ghost" onclick="goTo('modul/${prevM.id}')">Modul Sebelumnya</button>` : ""}
            ${nextM ? `<button class="btn btn-primary" onclick="goTo('modul/${nextM.id}')">Modul Berikutnya ⟶</button>` : `<button class="btn btn-primary" onclick="goTo('dashboard')">Kembali ke Dashboard</button>`}
          </div>
        </div>
      </div>
    </div>
    <footer class="app-footer">E-Learning Awareness SMI BPSDMP — konten bersumber dari Bahan Induk ISO 9001:2015, ISO 37001:2025, ISO 21001:2025 &amp; Integrasi SMI BPSDMP.</footer>
  `;
  paintModuleBody(m, prog);
}

window.switchModuleTab = function(key){
  currentModuleTab = key;
  const m = MODULES.find(x=>x.id === STATE.lastModuleId);
  const prog = STATE.moduleProgress[m.id];
  paintModule(m, prog);
};

function doneBanner(isDone, doneText, todoText){
  return `<div class="tab-status-banner ${isDone ? 'is-done' : 'is-todo'}">${isDone ? "✓ " + doneText : "○ " + todoText}</div>`;
}

function markTabComplete(prog, key){
  if(!prog.tabsCompleted[key]){
    prog.tabsCompleted[key] = true;
    evaluateModuleCompletion(prog);
    saveState();
  }
}

function evaluateModuleCompletion(prog){
  const allDone = MODULE_TABS.every(t => prog.tabsCompleted[t]);
  if(allDone){
    prog.status = "selesai";
  } else if(prog.status === "selesai"){
    prog.status = "sedang"; // jaga-jaga bila data lama tidak konsisten
  }
}

function paintModuleBody(m, prog){
  const body = document.getElementById("moduleBody");

  if(currentModuleTab === "materi"){
    const wasComplete = prog.status === "selesai";
    markTabComplete(prog, "materi");
    body.innerHTML = `
      ${doneBanner(true, "Anda sudah membuka bagian Materi.", "")}
      <div class="card hook-card"><p>💡 “${escapeHtml(m.hook)}”</p></div>
      <div class="card">
        <h3>🎯 Tujuan Pembelajaran</h3>
        <ul class="obj-list">${m.objectives.map(o=>`<li>${escapeHtml(o)}</li>`).join("")}</ul>
      </div>
      <div class="card">
        <h3>📘 Materi Inti</h3>
        ${m.sections.map(s=>`<div class="content-block"><h4>${escapeHtml(s.heading)}</h4><p>${escapeHtml(s.body)}</p></div>`).join("")}
      </div>
      <div class="card">
        <h3>🏢 Contoh Penerapan BPSDMP</h3>
        <div class="example-box"><div class="tag">Contoh Penerapan</div><p>${escapeHtml(m.example)}</p></div>
      </div>
      <div class="tab-next-hint">Lanjutkan ke bagian <b>Infografis</b> untuk melanjutkan modul ini. →</div>
    `;
    if(!wasComplete && prog.status === "selesai") refreshModuleChrome(m, prog);

  } else if(currentModuleTab === "infografis"){
    const wasComplete = prog.status === "selesai";
    markTabComplete(prog, "infografis");
    body.innerHTML = `
      ${doneBanner(true, "Anda sudah membuka bagian Infografis.", "")}
      <div class="card"><h3>🖼️ Infografis</h3>${renderInfographic(m.infographic)}</div>
      <div class="tab-next-hint">Lanjutkan ke bagian <b>Benar/Keliru</b>. →</div>
    `;
    if(!wasComplete && prog.status === "selesai") refreshModuleChrome(m, prog);

  } else if(currentModuleTab === "benarkeliru"){
    const totalTF = m.benarKeliru.length;
    const answeredTF = Object.keys(prog.tfAnswers).length;
    const tfDone = answeredTF >= totalTF;
    body.innerHTML = `<div class="card">
      <h3>✅❌ Benar atau Keliru?</h3>
      ${doneBanner(tfDone, "Seluruh pernyataan sudah dijawab.", `Jawab seluruh ${totalTF} pernyataan untuk menyelesaikan bagian ini (${answeredTF}/${totalTF}).`)}
      <div class="tf-list">
      ${m.benarKeliru.map((item,i)=>`
        <div class="tf-item">
          <div class="tf-statement">${i+1}. ${escapeHtml(item.statement)}</div>
          <div class="tf-buttons">
            <button class="tf-btn" data-choice="true" onclick="answerTF(this,${i},true,${item.answer})">BENAR</button>
            <button class="tf-btn" data-choice="false" onclick="answerTF(this,${i},false,${item.answer})">KELIRU</button>
          </div>
          <div class="tf-explain">${escapeHtml(item.explanation)}</div>
        </div>
      `).join("")}
      </div>
    </div>`;
    window.__tfData = m.benarKeliru;
    Object.keys(prog.tfAnswers).forEach(i=>{
      paintTFAnswer(parseInt(i,10), prog.tfAnswers[i]);
    });
    if(tfDone) markTabComplete(prog, "benarkeliru");

  } else if(currentModuleTab === "skenario"){
    const sc = m.scenario;
    const answered = prog.scenarioAnswered;
    body.innerHTML = `<div class="card">
      <h3>🎭 Skenario Interaktif</h3>
      ${doneBanner(answered, "Anda sudah menjawab skenario ini.", "Pilih salah satu tindakan untuk menyelesaikan bagian ini.")}
      <div class="scenario-title">${escapeHtml(sc.title)}</div>
      <div class="scenario-desc">${escapeHtml(sc.description)}</div>
      <div class="scenario-options">
        ${sc.options.map((o,i)=>`<button class="opt-btn" onclick="answerScenario(this,${i})">${escapeHtml(o.text)}</button>`).join("")}
      </div>
      <div id="scenarioFeedback" class="feedback-box"></div>
    </div>`;
    window.__scenarioData = sc;
    if(answered && prog.scenarioChoice !== undefined){
      paintScenarioAnswer(prog.scenarioChoice);
    }

  } else if(currentModuleTab === "kc"){
    const totalKC = m.knowledgeCheck.length;
    const answeredKC = Object.keys(prog.kcAnswers).length;
    const kcDone = answeredKC >= totalKC;
    body.innerHTML = `<div class="card">
      <h3>🧠 Knowledge Check</h3>
      ${doneBanner(kcDone, "Seluruh soal knowledge check sudah dijawab.", `Jawab seluruh ${totalKC} soal untuk menyelesaikan bagian ini (${answeredKC}/${totalKC}).`)}
      ${m.knowledgeCheck.map((q,qi)=>`
        <div class="kc-block">
          <div class="kc-q">${qi+1}. ${escapeHtml(q.q)}</div>
          <div class="kc-options" id="kcopts-${qi}">
            ${q.options.map((opt,oi)=>`<button class="opt-btn" onclick="answerKC(${qi},${oi})">${escapeHtml(opt)}</button>`).join("")}
          </div>
          <div class="feedback-box" id="kcfeedback-${qi}"></div>
        </div>
      `).join("")}
    </div>`;
    window.__kcData = m.knowledgeCheck;
    Object.keys(prog.kcAnswers).forEach(qi=>{
      paintKCAnswer(parseInt(qi,10), prog.kcAnswers[qi]);
    });
    if(kcDone) markTabComplete(prog, "kc");

  } else if(currentModuleTab === "rangkuman"){
    const allOtherDone = ["materi","infografis","benarkeliru","skenario","kc"].every(t=>prog.tabsCompleted[t]);
    body.innerHTML = `
      ${!allOtherDone ? `<div class="card" style="border-left:5px solid var(--gold-500);">
        <p style="margin:0;font-size:14px;color:var(--navy-800);">⚠️ Beberapa bagian sebelumnya (Materi, Infografis, Benar/Keliru, Skenario, atau Knowledge Check) belum Anda selesaikan. Silakan lengkapi terlebih dahulu agar modul ini berstatus SELESAI.</p>
      </div>` : ""}
      <div class="card">
        <h3>📋 Rangkuman</h3>
        <ul class="summary-list">${m.summary.map(s=>`<li>${escapeHtml(s)}</li>`).join("")}</ul>
      </div>
      <div class="takeaway-box">
        <div class="takeaway-icon">✅</div>
        <div><div class="lbl">Takeaway</div><p>${escapeHtml(m.takeaway)}</p></div>
      </div>
    `;
    const wasComplete = prog.status === "selesai";
    markTabComplete(prog, "rangkuman");
    if(!wasComplete && prog.status === "selesai"){
      refreshModuleChrome(m, prog);
    }
  }
}

window.answerTF = function(btn, i, choice, answer){
  const m = MODULES.find(x=>x.id === STATE.lastModuleId);
  const prog = STATE.moduleProgress[m.id];
  if(prog.tfAnswers[i] !== undefined) return; // sudah dijawab, kunci pilihan pertama
  prog.tfAnswers[i] = choice;
  saveState();
  paintTFAnswer(i, choice);
  const totalTF = m.benarKeliru.length;
  if(Object.keys(prog.tfAnswers).length >= totalTF){
    markTabComplete(prog, "benarkeliru");
    refreshModuleChrome(m, prog);
  }
};

function paintTFAnswer(i, choice){
  const item = window.__tfData[i];
  const items = document.querySelectorAll(".tf-item");
  const wrap = items[i];
  if(!wrap) return;
  const buttons = wrap.querySelectorAll(".tf-btn");
  buttons.forEach(b=>{
    b.disabled = true;
    const bChoice = b.getAttribute("data-choice") === "true";
    if(bChoice === choice){
      b.classList.add(choice === item.answer ? "selected-correct" : "selected-wrong");
    }
  });
  const explain = wrap.querySelector(".tf-explain");
  explain.classList.add("show", choice === item.answer ? "ok" : "bad");
}

window.answerScenario = function(btn, idx){
  const m = MODULES.find(x=>x.id === STATE.lastModuleId);
  const prog = STATE.moduleProgress[m.id];
  if(prog.scenarioAnswered) return;
  prog.scenarioAnswered = true;
  prog.scenarioChoice = idx;
  markTabComplete(prog, "skenario");
  saveState();
  paintScenarioAnswer(idx);
  refreshModuleChrome(m, prog);
};

function paintScenarioAnswer(idx){
  const sc = window.__scenarioData;
  const opt = sc.options[idx];
  const container = document.querySelector(".scenario-options");
  if(!container) return;
  container.querySelectorAll(".opt-btn").forEach((b,i)=>{
    b.disabled = true;
    if(i === idx) b.classList.add(opt.correct ? "correct" : "wrong");
  });
  const fb = document.getElementById("scenarioFeedback");
  fb.textContent = (opt.correct ? "✔ Tepat. " : "✘ Kurang tepat. ") + opt.feedback;
  fb.className = "feedback-box show " + (opt.correct ? "ok" : "bad");
}

function paintKCAnswer(qi, oi){
  const q = window.__kcData[qi];
  const optsWrap = document.getElementById(`kcopts-${qi}`);
  if(!optsWrap) return;
  optsWrap.querySelectorAll(".opt-btn").forEach((b,i)=>{
    b.disabled = true;
    if(i === q.correct) b.classList.add("correct");
    else if(i === oi) b.classList.add("wrong");
  });
  const fb = document.getElementById(`kcfeedback-${qi}`);
  const correct = oi === q.correct;
  fb.textContent = (correct ? "✔ Benar. " : "✘ Kurang tepat. ") + (q.feedback[oi] || "");
  fb.className = "feedback-box show " + (correct ? "ok" : "bad");
}

window.answerKC = function(qi, oi){
  const m = MODULES.find(x=>x.id === STATE.lastModuleId);
  const prog = STATE.moduleProgress[m.id];
  if(prog.kcAnswers[qi] !== undefined) return; // sudah dijawab
  prog.kcAnswers[qi] = oi;
  paintKCAnswer(qi, oi);
  const totalKC = m.knowledgeCheck.length;
  if(Object.keys(prog.kcAnswers).length >= totalKC){
    markTabComplete(prog, "kc");
    refreshModuleChrome(m, prog);
  }
  saveState();
};

// Memperbarui header progres & status tab tanpa menghapus jawaban yang sedang ditampilkan di body
function refreshModuleChrome(m, prog){
  const done = tabsDoneCount(prog);
  const total = moduleTabTotal();
  const row = document.querySelector(".module-progress-row");
  if(row){
    row.innerHTML = `
      <div class="module-mini-track" style="flex:1;max-width:260px;"><div class="module-mini-fill" style="width:${Math.round(done/total*100)}%"></div></div>
      <span class="module-progress-text">${done}/${total} bagian selesai</span>
      ${prog.status === "selesai" ? `<span class="status-badge status-selesai">✓ MODUL SELESAI</span>` : ""}
    `;
  }
  document.querySelectorAll(".screen-tab").forEach((el,i)=>{
    const key = MODULE_TABS[i];
    if(prog.tabsCompleted[key]) el.classList.add("done"); else el.classList.remove("done");
  });
}

/* ============================================================
   INFOGRAPHIC RENDERER (visual sederhana berbasis CSS)
   ============================================================ */
function renderInfographic(info){
  switch(info.type){
    case "venn3":
      return `<div class="infographic"><div class="venn-wrap">${renderVenn(info.labels, info.center)}</div></div>`;
    case "stakeholder_map":
      return `<div class="infographic"><div class="stakeholder-map">${info.items.map(i=>`<div class="stakeholder-item">${escapeHtml(i)}</div>`).join("")}</div></div>`;
    case "governance":
      return `<div class="infographic"><div class="gov-chain">${info.roles.map((r,i)=>`<div class="gov-box">${escapeHtml(r)}</div>${i<info.roles.length-1?'<span class="gov-arrow">→</span>':''}`).join("")}</div></div>`;
    case "risk_triangle":
      return `<div class="infographic"><div class="risk-triangle">${info.labels.map(l=>`<div class="risk-node">${escapeHtml(l)}</div>`).join("")}</div></div>`;
    case "competency_matrix":
      return `<div class="infographic"><div class="matrix-simple">${info.roles.map(r=>`<div class="matrix-row">👤 ${escapeHtml(r)}</div>`).join("")}</div></div>`;
    case "process_perspective":
      return `<div class="infographic">
        <div style="text-align:center;font-weight:800;color:var(--navy-800);margin-bottom:16px;">${escapeHtml(info.process)}</div>
        <div class="persp-row">${info.views.map(v=>`<div class="persp-card"><div class="iso-name">${escapeHtml(v.iso)}</div><div class="iso-q">${escapeHtml(v.question)}</div></div>`).join("")}</div>
      </div>`;
    case "evaluation_flow":
      return `<div class="infographic"><div class="flow-row">${info.flows.map(f=>`<div class="flow-box">${escapeHtml(f)}</div>`).join("<span class='gov-arrow'>+</span>")}</div>
        <div style="text-align:center;margin:14px 0;font-size:20px;color:var(--gold-500);">↓</div>
        <div style="text-align:center;"><div class="flow-box" style="background:var(--navy-800);color:#fff;display:inline-block;">${escapeHtml(info.target)}</div></div>
      </div>`;
    case "improvement_cycle":
      return `<div class="infographic"><div class="cycle-steps">${info.steps.map((s,i)=>`<div class="cycle-step">${i+1}. ${escapeHtml(s)}</div>`).join("")}</div></div>`;
    case "process_matrix":
      return `<div class="infographic"><table class="process-matrix">${info.rows.map(r=>`<tr><td>${escapeHtml(r)}</td><td>ISO 9001 · ISO 37001 · ISO 21001</td></tr>`).join("")}</table></div>`;
    case "closing":
      return `<div class="infographic"><div class="closing-banner">“${escapeHtml(info.message)}”</div></div>`;
    default:
      return "";
  }
}

function renderVenn(labels, center){
  return `
  <svg width="100%" height="280" viewBox="0 0 420 280" style="max-width:460px">
    <circle cx="150" cy="120" r="95" fill="#0f2a56" opacity="0.72"/>
    <circle cx="270" cy="120" r="95" fill="#c9a227" opacity="0.62"/>
    <circle cx="210" cy="200" r="95" fill="#1c3f73" opacity="0.62"/>
    <text x="95" y="90" fill="#fff" font-size="13" font-weight="700" font-family="Georgia,serif">${labels[0].split("\n").map((l,i)=>`<tspan x="95" dy="${i===0?0:16}">${escapeHtml(l)}</tspan>`).join("")}</text>
    <text x="255" y="90" fill="#3a2b00" font-size="13" font-weight="700" font-family="Georgia,serif">${labels[1].split("\n").map((l,i)=>`<tspan x="255" dy="${i===0?0:16}">${escapeHtml(l)}</tspan>`).join("")}</text>
    <text x="175" y="250" fill="#fff" font-size="13" font-weight="700" font-family="Georgia,serif">${labels[2].split("\n").map((l,i)=>`<tspan x="175" dy="${i===0?0:16}">${escapeHtml(l)}</tspan>`).join("")}</text>
    <text x="210" y="150" fill="#fff" font-size="12" font-weight="800" text-anchor="middle" font-family="Georgia,serif">${center.split("\n").map((l,i)=>`<tspan x="210" dy="${i===0?0:15}">${escapeHtml(l)}</tspan>`).join("")}</text>
  </svg>`;
}

/* ============================================================
   EXAM ENGINE
   ============================================================ */
window.startExam = function(){
  if(!allModulesComplete()){ alert("Selesaikan seluruh 10 modul terlebih dahulu."); return; }
  const questionIds = pickExamQuestions();
  STATE.exam.currentAttempt = {
    questionIds,
    answers: {},
    startedAt: new Date().toISOString(),
    currentIndex: 0
  };
  saveState();
  goTo("ujian");
  route();
};

function pickExamQuestions(){
  const byCategory = {
    "9001": QUESTION_BANK.filter(q=>q.category==="9001"),
    "37001": QUESTION_BANK.filter(q=>q.category==="37001"),
    "21001": QUESTION_BANK.filter(q=>q.category==="21001"),
    "integrasi": QUESTION_BANK.filter(q=>q.category==="integrasi")
  };
  function sample(arr, n){
    const copy = arr.slice();
    for(let i=copy.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [copy[i],copy[j]]=[copy[j],copy[i]]; }
    return copy.slice(0,n);
  }
  const picked = [
    ...sample(byCategory["9001"], 8),
    ...sample(byCategory["37001"], 8),
    ...sample(byCategory["21001"], 8),
    ...sample(byCategory["integrasi"], 6)
  ];
  // acak urutan soal final
  for(let i=picked.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [picked[i],picked[j]]=[picked[j],picked[i]]; }
  return picked.map(q=>q.id);
}

function getQuestionById(id){ return QUESTION_BANK.find(q=>q.id===id); }

function renderExam(){
  const attempt = STATE.exam.currentAttempt;
  if(!attempt){ goTo("dashboard"); return; }
  paintExam();
}

function paintExam(){
  const attempt = STATE.exam.currentAttempt;
  const idx = attempt.currentIndex;
  const qid = attempt.questionIds[idx];
  const q = getQuestionById(qid);
  const answeredCount = Object.keys(attempt.answers).length;

  const dots = attempt.questionIds.map((id,i)=>{
    const answered = attempt.answers[id] !== undefined;
    return `<button class="exam-dot ${answered?'answered':''} ${i===idx?'current':''}" onclick="jumpExamQuestion(${i})">${i+1}</button>`;
  }).join("");

  const options = q.options.map((opt,oi)=>{
    const selected = attempt.answers[qid] === oi;
    return `<label class="exam-opt ${selected?'selected':''}">
      <input type="radio" name="examopt" ${selected?'checked':''} onchange="selectExamAnswer('${qid}',${oi})"/>
      <span>${String.fromCharCode(65+oi)}. ${escapeHtml(opt)}</span>
    </label>`;
  }).join("");

  APP_EL.innerHTML = `
    ${topbarHtml()}
    <div class="page">
      <div class="container">
        <div class="exam-header">
          <div>
            <h2 style="margin:0;font-size:18px;">UJIAN AKHIR AWARENESS SMI</h2>
            <div class="exam-progress-text">Soal ${idx+1} dari ${attempt.questionIds.length} · Terjawab: ${answeredCount}/${attempt.questionIds.length}</div>
          </div>
          <div class="exam-timer">Batas Kelulusan: Nilai ≥ 75 (min. 23/30 benar)</div>
        </div>

        <div class="exam-q-card">
          <div class="exam-q-num">Soal ${idx+1} · Kategori: ${categoryLabel(q.category)}</div>
          <div class="exam-q-text">${escapeHtml(q.text)}</div>
          <div class="exam-options">${options}</div>
        </div>

        <div class="exam-nav">
          <div style="display:flex;gap:10px;">
            <button class="btn btn-ghost" onclick="examPrev()" ${idx===0?'disabled':''}>⟵ Sebelumnya</button>
            ${idx < attempt.questionIds.length-1
              ? `<button class="btn btn-outline" onclick="examNext()">Berikutnya ⟶</button>`
              : `<button class="btn btn-gold" onclick="submitExam()">SELESAIKAN UJIAN</button>`}
          </div>
        </div>
        <div class="card" style="margin-top:20px;">
          <div style="font-size:12px;font-weight:700;color:var(--gray-500);margin-bottom:10px;letter-spacing:.5px;">NAVIGASI SOAL</div>
          <div class="exam-dots">${dots}</div>
          <div style="margin-top:16px;text-align:right;">
            <button class="btn btn-gold btn-sm" onclick="submitExam()">SELESAIKAN UJIAN SEKARANG</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

window.selectExamAnswer = function(qid, oi){
  STATE.exam.currentAttempt.answers[qid] = oi;
  saveState();
  paintExam();
};
window.examNext = function(){
  const a = STATE.exam.currentAttempt;
  if(a.currentIndex < a.questionIds.length-1){ a.currentIndex++; saveState(); paintExam(); }
};
window.examPrev = function(){
  const a = STATE.exam.currentAttempt;
  if(a.currentIndex > 0){ a.currentIndex--; saveState(); paintExam(); }
};
window.jumpExamQuestion = function(i){
  STATE.exam.currentAttempt.currentIndex = i;
  saveState();
  paintExam();
};

function categoryLabel(cat){
  return {"9001":"ISO 9001", "37001":"ISO 37001", "21001":"ISO 21001", "integrasi":"Integrasi SMI"}[cat] || cat;
}

window.submitExam = function(){
  const attempt = STATE.exam.currentAttempt;
  const unanswered = attempt.questionIds.filter(id => attempt.answers[id] === undefined).length;
  if(unanswered > 0){
    const proceed = confirm(`Masih ada ${unanswered} soal yang belum dijawab. Soal yang tidak dijawab akan dianggap salah. Selesaikan ujian sekarang?`);
    if(!proceed) return;
  }
  let correctCount = 0;
  const categoryBreakdown = {"9001":{correct:0,total:0}, "37001":{correct:0,total:0}, "21001":{correct:0,total:0}, "integrasi":{correct:0,total:0}};
  attempt.questionIds.forEach(id=>{
    const q = getQuestionById(id);
    categoryBreakdown[q.category].total++;
    if(attempt.answers[id] === q.correct){
      correctCount++;
      categoryBreakdown[q.category].correct++;
    }
  });
  const score = (correctCount / TOTAL_EXAM_QUESTIONS) * 100;
  const passed = correctCount >= PASSING_COUNT;

  const record = {
    date: new Date().toISOString(),
    correctCount,
    total: TOTAL_EXAM_QUESTIONS,
    score,
    passed,
    categoryBreakdown,
    questionIds: attempt.questionIds,
    answers: attempt.answers
  };
  STATE.exam.attempts.push(record);

  // Sertifikat hanya diterbitkan pada KELULUSAN PERTAMA, nomor & tanggal tidak berubah setelahnya
  if(passed && !STATE.certificate){
    const now = new Date();
    const year = now.getFullYear();
    STATE.certificate = {
      number: generateCertNumber(year),
      dateStr: `Jakarta, ${formatTanggalIndonesia(now)}`,
      isoDate: now.toISOString(),
      score: score,
      issuedAt: now.toISOString()
    };
  }

  STATE.exam.currentAttempt = null;
  saveState();
  goTo("hasil");
  route();
};

/* ============================================================
   RESULT SCREEN
   ============================================================ */
function renderResult(){
  const attempts = STATE.exam.attempts;
  if(attempts.length === 0){ goTo("dashboard"); return; }
  const last = attempts[attempts.length-1];
  const passed = last.passed;

  const weakCategories = Object.entries(last.categoryBreakdown)
    .filter(([cat,d]) => d.total>0 && (d.correct/d.total) < 0.7)
    .map(([cat]) => categoryLabel(cat));

  APP_EL.innerHTML = `
    ${topbarHtml()}
    <div class="page">
      <div class="container">
        <div class="result-hero ${passed ? 'result-pass':'result-fail'}">
          <div class="result-icon">${passed ? "🎉" : "📘"}</div>
          <h1>${passed ? "SELAMAT!" : "ANDA BELUM LULUS"}</h1>
          ${passed ? `<div class="result-name">ANDA DINYATAKAN LULUS</div>` : ""}
          <div class="result-name">Nama Peserta: ${escapeHtml(STATE.participant.nameUpper)}</div>
          <div class="score-big">${last.score.toFixed(2)}</div>
          <div class="score-detail">Jawaban benar: ${last.correctCount} dari ${last.total} soal · Batas Kelulusan: 75</div>
          <div class="result-msg">${passed
            ? "Anda telah berhasil menyelesaikan E-Learning Awareness Sistem Manajemen Terintegrasi BPSDMP."
            : "Silakan pelajari kembali materi yang masih perlu diperkuat dan lakukan ujian ulang."}</div>
          <div class="result-actions">
            ${passed ? `
              <button class="btn btn-gold" onclick="goTo('sertifikat')">LIHAT SERTIFIKAT</button>
              <button class="btn btn-outline" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.6);" onclick="goTo('dashboard')">KEMBALI KE DASHBOARD</button>
            ` : `
              <button class="btn btn-gold" onclick="goTo('dashboard')">PELAJARI KEMBALI</button>
              <button class="btn btn-outline" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.6);" onclick="startExam()">ULANGI UJIAN</button>
            `}
          </div>
        </div>
        ${weakCategories.length > 0 ? `
        <div class="weak-areas">
          <h3>📌 Area yang perlu diperkuat</h3>
          <div>${weakCategories.map(c=>`<span class="weak-tag">${escapeHtml(c)}</span>`).join("")}</div>
          <p style="font-size:13px;color:var(--gray-500);margin-top:10px;">Fokuskan kembali pembelajaran pada modul-modul terkait area di atas sebelum mengikuti ujian ulang.</p>
        </div>` : ""}
      </div>
    </div>
  `;
}

/* ============================================================
   CERTIFICATE SCREEN
   ============================================================ */
const CERT_FRONT_SRC = "assets/sertifikat-depan.jpg";
const CERT_BACK_SRC = "assets/sertifikat-belakang.jpg";

function renderCertificate(){
  if(!STATE.certificate){ goTo("dashboard"); return; }
  APP_EL.innerHTML = `
    ${topbarHtml()}
    <div class="page">
      <div class="container">
        <div class="section-title" style="margin-top:0;">Sertifikat Kelulusan</div>
        <div class="cert-preview-wrap">
          <div class="cert-canvas-wrap"><canvas id="certCanvasFront"></canvas></div>
          <div class="cert-meta">
            <span><b>No. Sertifikat:</b> ${escapeHtml(STATE.certificate.number)}</span>
            <span><b>Tanggal:</b> ${escapeHtml(STATE.certificate.dateStr)}</span>
            <span><b>Nilai:</b> ${STATE.certificate.score.toFixed(2)}</span>
          </div>
        </div>
        <div class="cert-preview-wrap">
          <div class="cert-canvas-wrap"><canvas id="certCanvasBack"></canvas></div>
        </div>
        <div class="cert-actions">
          <button class="btn btn-gold" id="downloadPdfBtn">⬇ UNDUH SERTIFIKAT (PDF)</button>
          <button class="btn btn-outline" onclick="goTo('dashboard')">KEMBALI KE DASHBOARD</button>
        </div>
      </div>
    </div>
  `;
  drawCertificates();
}

function loadImage(src){
  return new Promise((resolve,reject)=>{
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = ()=>resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function drawCertificates(){
  const cert = STATE.certificate;
  const name = STATE.participant.nameUpper;

  try{
    const frontImg = await loadImage(CERT_FRONT_SRC);
    const backImg = await loadImage(CERT_BACK_SRC);

    const frontCanvas = document.getElementById("certCanvasFront");
    const backCanvas = document.getElementById("certCanvasBack");

    drawFront(frontCanvas, frontImg, name, cert);
    drawBack(backCanvas, backImg, cert);

    window.__certCanvases = { frontCanvas, backCanvas };
  }catch(e){
    console.error("Gagal memuat template sertifikat", e);
    document.querySelector(".cert-preview-wrap").innerHTML = `<p style="color:var(--red-600)">Gagal memuat gambar template sertifikat. Pastikan folder assets/ tersedia di sebelah index.html.</p>`;
  }
}

function fitNameFontSize(ctx, text, maxWidth, baseSize){
  let size = baseSize;
  ctx.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`;
  while(ctx.measureText(text).width > maxWidth && size > 24){
    size -= 2;
    ctx.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`;
  }
  return size;
}

function drawFront(canvas, img, name, cert){
  const W = img.naturalWidth, H = img.naturalHeight;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, W, H);

  // Koordinat dikalibrasi terhadap template asli (1316x924) menggunakan grid piksel.

  // 1) Nama peserta — menutup placeholder "Nama Peserta" lalu menulis nama sebenarnya
  ctx.fillStyle = "#fafafa";
  ctx.fillRect(W*0.18, H*0.412, W*0.64, H*0.105);
  const nameX = W * 0.497;
  const nameY = H * 0.463;
  const maxWidth = W * 0.56;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#12213f";
  const size = fitNameFontSize(ctx, name, maxWidth, Math.round(H*0.072));
  ctx.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(name, nameX, nameY);

  // 2) Tanggal — menutup tanggal statis template lalu menulis tanggal kelulusan dinamis
  ctx.fillStyle = "#fafafa";
  ctx.fillRect(W*0.335, H*0.730, W*0.30, H*0.034);
  ctx.font = `600 ${Math.round(H*0.024)}px 'Segoe UI', sans-serif`;
  ctx.fillStyle = "#0b1f3f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(cert.dateStr, W*0.460, H*0.747);

  // 3) Nomor sertifikat — menutup nomor placeholder pada kotak pojok kanan bawah
  ctx.fillStyle = "#fafcfc";
  ctx.fillRect(W*0.745, H*0.930, W*0.205, H*0.048);
  ctx.font = `700 ${Math.round(H*0.021)}px 'Segoe UI', sans-serif`;
  ctx.fillStyle = "#1a1a1a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`No. ${cert.number}`, W*0.843, H*0.961);
}

function drawBack(canvas, img, cert){
  const W = img.naturalWidth, H = img.naturalHeight;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, W, H);

  // Tanggal Penyelesaian — menutup nilai statis lalu menulis tanggal kelulusan dinamis
  ctx.fillStyle = "#faf6f2";
  ctx.fillRect(W*0.790, H*0.745, W*0.175, H*0.036);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#0b1f3f";
  ctx.font = `700 ${Math.round(H*0.020)}px 'Segoe UI', sans-serif`;
  ctx.fillText(cert.dateStr.replace("Jakarta, ",""), W*0.800, H*0.763);
  // Status Kelulusan pada template sudah "LULUS" secara statis dan sudah sesuai — tidak perlu ditimpa.
}

/* ============================================================
   PDF EXPORT — pure vanilla-JS PDF builder (tanpa dependensi CDN)
   Membungkus JPEG canvas sertifikat menjadi file PDF 2 halaman
   secara langsung di browser, sehingga tetap berfungsi pada
   jaringan internal yang memblokir CDN eksternal.
   ============================================================ */
function dataUrlToUint8Array(dataUrl){
  const base64 = dataUrl.split(",")[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function buildPdfFromJpegPages(pages){
  // pages: [{bytes:Uint8Array, width:number, height:number}, ...]
  let nextObj = 1;
  const catalogNum = nextObj++;
  const pagesNum = nextObj++;
  const pageEntries = pages.map(p => {
    const imgNum = nextObj++, pageNum = nextObj++, contentNum = nextObj++;
    return { p, imgNum, pageNum, contentNum };
  });
  const totalObjs = nextObj;

  const parts = [];
  parts.push({ num: catalogNum, text: `<< /Type /Catalog /Pages ${pagesNum} 0 R >>` });
  const kids = pageEntries.map(e => `${e.pageNum} 0 R`).join(" ");
  parts.push({ num: pagesNum, text: `<< /Type /Pages /Kids [${kids}] /Count ${pageEntries.length} >>` });

  pageEntries.forEach(e => {
    const { p, imgNum, pageNum, contentNum } = e;
    parts.push({
      num: pageNum,
      text: `<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${p.width} ${p.height}] /Resources << /XObject << /Im${imgNum} ${imgNum} 0 R >> >> /Contents ${contentNum} 0 R >>`
    });
    parts.push({
      num: imgNum,
      streamBinary: p.bytes,
      dictText: `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>`
    });
    parts.push({ num: contentNum, streamText: `q ${p.width} 0 0 ${p.height} 0 0 cm /Im${imgNum} Do Q` });
  });

  parts.sort((a,b)=>a.num-b.num);

  const chunks = [];
  let offset = 0;
  const xrefOffsets = {};
  const enc = new TextEncoder();
  function pushBytes(bytes){ chunks.push(bytes); offset += bytes.length; }
  function pushStr(s){ pushBytes(enc.encode(s)); }

  pushStr("%PDF-1.4\n");
  parts.forEach(part => {
    xrefOffsets[part.num] = offset;
    pushStr(`${part.num} 0 obj\n`);
    if(part.text){
      pushStr(part.text + "\nendobj\n");
    } else if(part.streamBinary){
      pushStr(part.dictText + "\nstream\n");
      pushBytes(part.streamBinary);
      pushStr("\nendstream\nendobj\n");
    } else if(part.streamText){
      const bytes = enc.encode(part.streamText);
      pushStr(`<< /Length ${bytes.length} >>\nstream\n`);
      pushBytes(bytes);
      pushStr("\nendstream\nendobj\n");
    }
  });

  const xrefStart = offset;
  pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
  for(let i=1;i<totalObjs;i++){
    pushStr(`${String(xrefOffsets[i]).padStart(10,"0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root ${catalogNum} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const totalLen = chunks.reduce((s,b)=>s+b.length,0);
  const result = new Uint8Array(totalLen);
  let pos = 0;
  chunks.forEach(b=>{ result.set(b, pos); pos += b.length; });
  return result;
}

document.addEventListener("click", (e)=>{
  if(e.target && e.target.id === "downloadPdfBtn"){
    downloadCertificatePdf();
  }
});

async function downloadCertificatePdf(){
  const { frontCanvas, backCanvas } = window.__certCanvases || {};
  if(!frontCanvas || !backCanvas){ alert("Sertifikat belum siap dirender."); return; }

  const btn = document.getElementById("downloadPdfBtn");
  const originalLabel = btn ? btn.textContent : null;
  if(btn){ btn.disabled = true; btn.textContent = "MENYIAPKAN PDF..."; }

  try{
    const frontBytes = dataUrlToUint8Array(frontCanvas.toDataURL("image/jpeg", 0.95));
    const backBytes = dataUrlToUint8Array(backCanvas.toDataURL("image/jpeg", 0.95));
    const pdfBytes = buildPdfFromJpegPages([
      { bytes: frontBytes, width: frontCanvas.width, height: frontCanvas.height },
      { bytes: backBytes, width: backCanvas.width, height: backCanvas.height }
    ]);
    const blob = new Blob([pdfBytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const fileName = `Sertifikat_SMI_BPSDMP_${STATE.participant.nameUpper.replace(/\s+/g,"_")}.pdf`;
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
  }catch(err){
    console.error("Gagal membuat PDF sertifikat", err);
    alert("Terjadi kesalahan saat membuat PDF. Silakan coba lagi.");
  }finally{
    if(btn){ btn.disabled = false; btn.textContent = originalLabel; }
  }
}

/* ============================================================
   INIT
   ============================================================ */
route();
