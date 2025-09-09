(function(){
  const $ = sel => document.querySelector(sel);
  const logEl = $('#log');
  const listEl = $('#fileList');
  const statsEl = $('#stats');
  const mergeBtn = $('#mergeBtn');
  const clearBtn = $('#clearBtn');
  const fileInput = $('#fileInput');
  const drop = $('#drop');
  const pickBtn = $('#pickBtn');

  let SQL, sqlReady = initSql();
  let entries = []; // {name, type: 'zip'|'db', zip?, dbBytes?, meta}

  pickBtn.addEventListener('click', ()=> fileInput.click());
  fileInput.addEventListener('change', e => handleFiles(e.target.files));

  ;['dragenter','dragover'].forEach(ev=> drop.addEventListener(ev, e=>{ e.preventDefault(); drop.classList.add('dragover'); }));
  ;['dragleave','drop'].forEach(ev=> drop.addEventListener(ev, e=>{ e.preventDefault(); drop.classList.remove('dragover'); }));
  drop.addEventListener('drop', e => handleFiles(e.dataTransfer.files));

  clearBtn.addEventListener('click', ()=>{ entries = []; renderList(); renderStats(); logEl.textContent = ''; mergeBtn.disabled = true; fileInput.value = ''; });
  mergeBtn.addEventListener('click', ()=> mergeAll().catch(err=> log('❌ Fehler beim Mergen: '+err.message, 'error')));

  function log(msg, level){
    const prefix = level==='error'?'[ERROR] ': level==='warn'?'[WARN] ' : level==='ok'?'[OK] ' : '';
    logEl.textContent += prefix + msg + "\n"; logEl.scrollTop = logEl.scrollHeight;
  }

  async function initSql(){
    return new Promise(resolve=>{
      window.initSqlJs({ locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/${file}` })
        .then(SQLLib=>{ SQL = SQLLib; resolve(); });
    });
  }

  async function handleFiles(fileList){
    for(const f of fileList){
      const arr = new Uint8Array(await f.arrayBuffer());
      // Identify type
      let entry = { name: f.name, type: 'unknown', meta: {} };
      // Try as ZIP
      try{
        const zip = await JSZip.loadAsync(arr).catch(()=>null);
        if(zip){
          entry.type = 'zip';
          entry.zip = zip;
          entry.meta.files = Object.keys(zip.files);
          // guess db path
          const dbPath = entry.meta.files.find(p=>/userData\.db$/i.test(p)) || entry.meta.files.find(p=>/\.db$/i.test(p));
          if(dbPath){
            entry.meta.dbPath = dbPath;
            entry.dbBytes = new Uint8Array(await zip.file(dbPath).async('uint8array'));
          }
        }
      }catch(e){ /* ignore */ }
      // If not ZIP, try raw SQLite signature
      if(entry.type==='unknown'){
        const isSQLite = arr.length>16 && (arr[0]===0x53 && arr[1]===0x51 && arr[2]===0x4c && arr[3]===0x69); // 'SQLite format 3\0'
        if(isSQLite){ entry.type='db'; entry.dbBytes = arr; }
      }
      if(entry.type==='unknown'){
        log(`⚠️ ${f.name}: Unbekanntes Format. Erwarte .jwlibrary/.zip (mit userData.db) oder .db`, 'warn');
      } else {
        entries.push(entry);
        log(`➕ Datei hinzugefügt: ${f.name} (${entry.type.toUpperCase()})`);
      }
    }
    renderList();
    renderStats();
    mergeBtn.disabled = entries.filter(e=>e.dbBytes).length < 2;
  }

  function renderList(){
    listEl.innerHTML = entries.map((e,i)=>{
      const dbMark = e.dbBytes? '<span class="pill">DB erkannt</span>':'';
      const path = e.meta?.dbPath? `<span class="muted"> – ${e.meta.dbPath}</span>`:'';
      return `<div class="row"><div style="flex:1"><strong>${i+1}. ${escapeHtml(e.name)}</strong>${path}<div class="muted">${e.type.toUpperCase()}</div></div>${dbMark}</div>`;
    }).join('');
  }

  function renderStats(){
    const total = entries.length;
    const withDb = entries.filter(e=>e.dbBytes).length;
    statsEl.innerHTML = `
      <div class="kv"><div class="muted">Dateien</div><div><strong>${total}</strong></div></div>
      <div class="kv"><div class="muted">DBs gefunden</div><div><strong>${withDb}</strong></div></div>
    `;
  }

  async function mergeAll(){
    await sqlReady; if(entries.filter(e=>e.dbBytes).length<2) return;
    log('⏳ Initialisiere Merge…');

    // Use the first DB as base, preserve its ZIP skeleton if available
    const base = entries.find(e=>e.dbBytes);
    let mergedDb = new SQL.Database(base.dbBytes);

    // Collect table info from base
    const tables = listUserTables(mergedDb);
    log(`📋 Tabellen (Basis): ${tables.map(t=>t.name).join(', ')}`);

    const rest = entries.filter(e=>e!==base && e.dbBytes);
    for(const e of rest){
      log(`\n🔗 Mische: ${e.name}`);
      const other = new SQL.Database(e.dbBytes);
      await mergeDatabase(mergedDb, other);
      other.close();
    }

    log('\n🧪 Konsistenzprüfung…');
    // Simple vacuum to clean
    try{ mergedDb.run('VACUUM'); }catch(_){ /* may fail in sql.js */ }

    const outBytes = mergedDb.export();
    mergedDb.close();

    // Package result
    const stamp = new Date().toISOString().replace(/[:.]/g,'-');
    if(base.type==='zip' && base.zip){
      const outZip = new JSZip();
      // copy all non-db files from base zip
      await Promise.all(Object.keys(base.zip.files).map(async path=>{
        if(path===base.meta.dbPath) return; // skip old DB
        const file = base.zip.file(path);
        if(file){ outZip.file(path, await file.async('uint8array')); }
      }));
      const dbPath = base.meta.dbPath || 'userData.db';
      outZip.file(dbPath, outBytes);
      const blob = await outZip.generateAsync({ type:'blob', compression:'DEFLATE' });
      downloadBlob(blob, `JWL-merged-${stamp}.jwlibrary`);
      log(`✅ Fertig. Ausgabedatei: JWL-merged-${stamp}.jwlibrary`, 'ok');
    } else {
      const blob = new Blob([outBytes], {type:'application/octet-stream'});
      downloadBlob(blob, `JWL-userData-merged-${stamp}.db`);
      log(`✅ Fertig. Ausgabedatei: JWL-userData-merged-${stamp}.db`, 'ok');
    }
  }

  function listUserTables(db){
    const res = db.exec("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
    const rows = (res[0]?.values||[]).map(([name, sql])=>({name, sql}));
    return rows;
  }

  async function mergeDatabase(targetDb, sourceDb){
    const tTables = listUserTables(targetDb);
    const sTables = listUserTables(sourceDb);
    const common = sTables.filter(st=> tTables.find(tt=>tt.name===st.name));
    // Create any tables present in source but missing in target (schema drift)
    for(const st of sTables){
      if(!tTables.find(tt=>tt.name===st.name)){
        if(st.sql){ try{ targetDb.run(st.sql); log(`➕ Tabelle erstellt: ${st.name}`);}catch(e){ log(`⚠️ Tabelle ${st.name} konnte nicht erstellt werden (${e.message})`, 'warn'); } }
      }
    }

    // For each table, merge rows
    for(const tab of sTables){
      await mergeTable(targetDb, sourceDb, tab.name).catch(err=> log(`⚠️ ${tab.name}: ${err.message}`, 'warn'));
    }
  }

  async function mergeTable(targetDb, sourceDb, table){
    // Gather schema + key hints
    const cols = colInfo(sourceDb, table);
    if(cols.length===0) return;
    const pkCols = cols.filter(c=>c.pk>0).sort((a,b)=>a.pk-b.pk).map(c=>c.name);
    const lc = s=> s.toLowerCase();
    const has = n => cols.find(c=>lc(c.name)===lc(n));
    const tsCol = has('LastModified')?.name || has('lastModified')?.name || has('ModifiedAt')?.name || has('updatedAt')?.name || null;
    const guidCol = has('Guid')?.name || has('GUID')?.name || has('guid')?.name || null;

    const srcRows = rows(sourceDb, `SELECT * FROM ${q(table)}`);
    if(srcRows.length===0) return;

    let inserted=0, updated=0, skipped=0;

    // Ensure all missing columns (schema drift) exist in target (best effort: add nullable columns)
    const tCols = colInfo(targetDb, table).map(c=>c.name);
    for(const c of cols){
      if(!tCols.includes(c.name)){
        try{ targetDb.run(`ALTER TABLE ${q(table)} ADD COLUMN ${q(c.name)} ${c.type||''}`); log(`↳ Spalte ergänzt: ${table}.${c.name}`); }catch(_){ /* ignore */ }
      }
    }

    const tPkCols = colInfo(targetDb, table).filter(c=>c.pk>0).sort((a,b)=>a.pk-b.pk).map(c=>c.name);

    for(const row of srcRows){
      // Determine selector for equality
      let where = '';
      const params = [];
      if(tPkCols.length){
        where = tPkCols.map(c=>`${q(c)} = ?`).join(' AND ');
        for(const c of tPkCols) params.push(row[c]);
      } else if(guidCol){
        where = `${q(guidCol)} = ?`; params.push(row[guidCol]);
      } else {
        // fallback: hash over all columns to detect duplicates
        const json = JSON.stringify(row);
        row.__hash = simpleHash(json);
        // Ensure target has a helper column if not exists
        try{ targetDb.run(`ALTER TABLE ${q(table)} ADD COLUMN __merge_hash`); }catch(_){/* may already exist */}
        where = `__merge_hash = ?`; params.push(row.__hash);
      }

      const existing = rows(targetDb, `SELECT * FROM ${q(table)} WHERE ${where} LIMIT 1`, params)[0];

      if(!existing){
        // Insert
        const colsList = Object.keys(row);
        const qs = colsList.map(_=>'?').join(',');
        const stmt = targetDb.prepare(`INSERT INTO ${q(table)} (${colsList.map(q).join(',')}) VALUES (${qs})`);
        stmt.bind(colsList.map(k=> row[k]));
        stmt.step(); stmt.free(); inserted++;
      } else {
        // Conflict: decide update?
        if(tsCol && row[tsCol] != null && (existing[tsCol] == null || row[tsCol] > existing[tsCol])){
          // newer wins – update all columns
          const colsList = Object.keys(row);
          const set = colsList.map(c=> `${q(c)} = ?`).join(',');
          const stmt = targetDb.prepare(`UPDATE ${q(table)} SET ${set} WHERE ${where}`);
          const values = [...colsList.map(k=> row[k]), ...params];
          stmt.bind(values); stmt.step(); stmt.free(); updated++;
        } else {
          skipped++;
        }
      }
    }
    log(`• ${table}: +${inserted} neu, ${updated} aktualisiert, ${skipped} übersprungen`);
  }

  function rows(db, sql, params=[]){
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const out = [];
    while(stmt.step()){
      const r = stmt.getAsObject();
      out.push(r);
    }
    stmt.free();
    return out;
  }

  function colInfo(db, table){
    const res = rows(db, `PRAGMA table_info(${q(table)})`);
    return res.map(r=>({ cid:r.cid, name:r.name, type:r.type, notnull:r.notnull, dflt:r.dflt_value, pk:r.pk }));
  }

  function q(id){ return '`'+String(id).replace(/`/g,'``')+'`'; }
  function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }

  function simpleHash(str){ // djb2
    let h = 5381; for(let i=0;i<str.length;i++){ h = ((h<<5) + h) + str.charCodeAt(i); h|=0; }
    return h;
  }

  function downloadBlob(blob, filename){
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url; a.download = filename; a.style.display='none';
    document.body.appendChild(a); a.click();
    setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); }, 2000);
  }
})();