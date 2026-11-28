// app.js - participant flow: consent -> code -> enrol -> instructions -> practice -> main (-> transfer) -> upload -> finish.
(function () {
  'use strict';
  var CFG = window.RT_CONFIG, Core = window.RTCore;
  var app = document.getElementById('app');
  var params = new URLSearchParams(location.search);
  var GROUP = ({ t: 'Training', c: 'NoTraining' })[(params.get('g') || '').toLowerCase()] || null;
  var SESSION = ({ '1': 'Immediate', '2': 'Delayed' })[params.get('s') || ''] || null;
  var TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  var DEV = Core.detectDevice(navigator.userAgent, { maxTouchPoints: navigator.maxTouchPoints || 0 });
  var SESSION_ID = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('s' + Date.now() + Math.random().toString(36).slice(2));
  var STIM = null;
  var st = { pid: null, mode: null, enrol: null, queue: [], done: {}, inTask: false, fatal: null, listId: null, form: null, seed: null };

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable: continue without local backup */ } }
  function qKey() { return 'rt:q:' + st.pid + ':' + SESSION; }
  function dKey() { return 'rt:d:' + st.pid + ':' + SESSION; }
  function modeBanner() { return st.mode === 'pilot' ? '<div class="rt-banner">Pilot mode</div>' : ''; }
  function show(html) { app.innerHTML = '<div class="rt-wrap rt-form">' + html + '</div>'; }
  function waitClick(sel) { return new Promise(function (res) { app.querySelector(sel).addEventListener('click', function () { res(); }); }); }

  // ---------- API ----------
  async function api(path, body, retries) {
    var last = { ok: false, status: 0 };
    for (var a = 0; a <= retries; a++) {
      try {
        var r = await fetch(CFG.API_BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        var j = null; try { j = await r.json(); } catch (e) { /* no body */ }
        if (r.ok) return { ok: true, status: r.status, body: j };
        last = { ok: false, status: r.status, body: j, fatal: r.status >= 400 && r.status < 500 && r.status !== 429 };
        if (last.fatal) return last;
      } catch (e) { last = { ok: false, status: 0, error: String(e) }; }
      if (a < retries) await sleep(800 * Math.pow(2, a));
    }
    return last;
  }
  function ident() { return { participant_id: st.pid, group: GROUP, session: SESSION }; }

  // ---------- upload queue ----------
  var flushChain = Promise.resolve();
  function persist() { lsSet(qKey(), st.queue); lsSet(dKey(), st.done); }
  var flushQueued = false;
  function scheduleFlush(force) {
    if (!force && flushQueued) return flushChain;          // do not stack background attempts during an outage
    flushQueued = true;
    var clear = function () { flushQueued = false; };
    flushChain = flushChain.then(function () { return flushOnce(force); }).then(clear, clear);
    return flushChain;
  }
  async function flushOnce(force) {
    while (st.queue.length >= (force ? 1 : 10)) {
      var batch = st.queue.slice(0, 20);
      var env = ident(); env.trials = batch;
      var r = await api('/trials', env, force ? 3 : 1);
      if (r.ok) {
        var sent = {}; batch.forEach(function (t) { sent[t.response_key] = 1; });
        st.queue = st.queue.filter(function (t) { return !sent[t.response_key]; });
        persist();
      } else { if (r.fatal) st.fatal = r.body || { error: 'rejected' }; break; }
    }
  }

  // ---------- screens ----------
  function stopWith(html) { st.inTask = false; show('<h1>Reading Task</h1>' + html); }

  async function welcome() {
    if (!GROUP || !SESSION) { stopWith('<p>This link is incomplete. Please use the link you were given.</p>'); return false; }
    show('<h1>Reading Task</h1>' + CFG.CONSENT_HTML +
      '<div class="rt-actions"><button class="rt-btn" id="agree">I agree</button><button class="rt-btn" id="decline">I do not agree</button></div>');
    var choice = await new Promise(function (res) {
      app.querySelector('#agree').addEventListener('click', function () { res(true); });
      app.querySelector('#decline').addEventListener('click', function () { res(false); });
    });
    if (!choice) { stopWith('<p>Thank you. Nothing has been recorded. You can close this window.</p>'); return false; }
    return true;
  }

  async function askCode() {
    var err = '';
    for (;;) {
      show('<h1>Reading Task</h1><p>Please enter the participant code you were given.</p>' +
        '<p style="text-align:center"><input type="text" id="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false"></p>' +
        '<div class="err" id="err" style="text-align:center">' + esc(err) + '</div><div class="rt-actions"><button class="rt-btn" id="go">Continue</button></div>');
      var input = app.querySelector('#code'); input.focus();
      var code = await new Promise(function (res) {
        function go() { res(input.value.trim().toUpperCase()); }
        app.querySelector('#go').addEventListener('click', go);
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
      });
      if (!/^[TCP]\d{3}$/.test(code)) { err = 'That code does not look right. Please check it and try again.'; continue; }
      if ((code[0] === 'T' && GROUP !== 'Training') || (code[0] === 'C' && GROUP !== 'NoTraining')) { err = 'That code does not match this link. Please check your link and code.'; continue; }
      return code;
    }
  }

  async function enrol() {
    for (;;) {
      show('<p class="rt-small" style="text-align:center">Connecting...</p>');
      var r = await api('/enroll', { participant_id: st.pid, group: GROUP }, 2);
      if (r.ok) return r.body;
      if (r.fatal) {
        stopWith('<p>' + (r.status === 409 ? 'This code is already registered in a different group. Please contact the researcher.' : 'This code could not be used. Please check it or contact the researcher.') + '</p>');
        return null;
      }
      show('<h1>Reading Task</h1><p>We could not connect. Please check your internet connection and try again.</p><div class="rt-actions"><button class="rt-btn" id="retry">Try again</button></div>');
      await waitClick('#retry');
    }
  }

  function instructionsHtml() {
    var go = TOUCH ? 'tap <b>Continue</b>' : 'press the <span class="rt-key">SPACE</span> bar';
    var yn = TOUCH ? 'tap <b>Yes</b> or <b>No</b>' : 'press <span class="rt-key">F</span> for <b>Yes</b> or <span class="rt-key">J</span> for <b>No</b>';
    return modeBanner() + '<h1>Instructions</h1><p>You will read sentences on the screen, one at a time. Read each sentence at your normal pace.</p>' +
      '<p>When you have finished reading, ' + go + '. A yes/no question about the sentence will then appear: ' + yn + '.</p>' +
      '<p>Please answer as accurately as you can. First there are a few practice sentences.</p>';
  }

  function makeRow(t, d) {
    var it = t.item;
    return {
      response_key: Core.buildKey(st.pid, SESSION, t.form, t.block, it.item_id),
      participant_id: st.pid, group: GROUP, session: SESSION, form: t.form, list_id: st.listId, block: t.block,
      trial_number: t.n, item_id: it.item_id, stimulus_key: it.stimulus_key, item_type: it.item_type, transfer_structure: it.transfer_structure || '',
      sentence: it.sentence, comprehension_question: it.question, correct_answer: it.correct, response: d.response, accuracy: d.accuracy,
      reading_time_ms: d.reading_time_ms, decision_rt_ms: d.decision_rt_ms, object_condition: it.object_condition, comma_condition: it.comma_condition,
      verb_type: it.verb_type, semantic_plausibility: it.semantic_plausibility, subordinator: it.subordinator, item_status: it.item_status,
      timestamp_utc: d.timestamp_utc, question_onset_utc: d.question_onset_utc, response_utc: d.response_utc, session_id: SESSION_ID,
      device_type: DEV.device_type, browser: DEV.browser, os: DEV.os, user_agent: navigator.userAgent,
      viewport: window.innerWidth + 'x' + window.innerHeight, input_modality: d.input_modality, response_input: d.response_input,
      task_version: CFG.TASK_VERSION, order_seed: st.seed, blur_count: d.blur_count
    };
  }

  function buildTimeline(resuming) {
    var tl = [];
    function trialNode(t) {
      return {
        type: jsPsychItemTrial, item: t.item, touch: TOUCH, feedback: t.block === 'practice',
        on_finish: function (d) {
          var key = Core.buildKey(st.pid, SESSION, t.form, t.block, t.item.item_id);
          st.queue.push(makeRow(t, d)); st.done[key] = 1; persist();
          if (st.queue.length >= 10) scheduleFlush(false);
        }
      };
    }
    function pending(list) { return list.filter(function (t) { return !st.done[Core.buildKey(st.pid, SESSION, t.form, t.block, t.item.item_id)]; }); }
    var practice = Core.simpleItems(STIM.practice).map(function (it, i) { return { item: it, form: 'PRACTICE', block: 'practice', n: i + 1 }; });
    var main = Core.orderItems(Core.buildList(STIM, st.listId), st.pid + '_' + SESSION + '_main').map(function (it, i) { return { item: it, form: st.form, block: 'main', n: i + 1 }; });
    var transfer = SESSION === 'Delayed'
      ? Core.orderItems(Core.simpleItems(STIM.transfer), st.pid + '_' + SESSION + '_transfer', { maxKindRun: 99, minFillerPos: 0 }).map(function (it, i) { return { item: it, form: 'TRANSFER', block: 'transfer', n: i + 1 }; })
      : [];
    st.seed = st.pid + '_' + SESSION;
    if (!resuming) {
      tl.push({ type: jsPsychInfoScreen, html: instructionsHtml(), button_label: 'Start practice', touch: TOUCH });
      pending(practice).forEach(function (t) { tl.push(trialNode(t)); });
      tl.push({ type: jsPsychInfoScreen, html: modeBanner() + '<h1>Practice finished</h1><p>The main task is next. There is no feedback from now on.</p>', button_label: 'Start', touch: TOUCH });
    } else {
      tl.push({ type: jsPsychInfoScreen, html: modeBanner() + '<h1>Welcome back</h1><p>You will continue where you stopped.</p>', button_label: 'Continue', touch: TOUCH });
    }
    pending(main).forEach(function (t) { tl.push(trialNode(t)); });
    var tr = pending(transfer);
    if (tr.length) {
      if (tr.length === transfer.length) tl.push({ type: jsPsychInfoScreen, html: modeBanner() + '<h1>Next part</h1><p>The task continues with a few more sentences, in the same way.</p>', button_label: 'Continue', touch: TOUCH });
      tr.forEach(function (t) { tl.push(trialNode(t)); });
    }
    return tl;
  }

  async function finalize() {
    st.inTask = false;
    for (;;) {
      show('<h1>Reading Task</h1><p class="rt-small" style="text-align:center">Saving your responses. Please keep this window open...</p>');
      await scheduleFlush(true);
      if (!st.queue.length) {
        var r = await api('/session/complete', ident(), 3);
        if (r.ok) { lsSet(qKey(), []); return done(); }
      }
      var fatal = st.fatal ? '<p>A problem occurred while saving. Please contact the researcher and mention your code (' + esc(st.pid) + ').</p>' : '';
      show('<h1>Reading Task</h1><p>Your responses could not be saved yet. They are stored on this device. Please check your internet connection and try again, ' +
        'or open this same link later with the same code: the saved responses will be sent automatically.</p>' + fatal +
        '<div class="rt-actions"><button class="rt-btn" id="retry">Try again</button></div>');
      await waitClick('#retry');
    }
  }
  function done() {
    show('<h1>Thank you</h1><p style="text-align:center">Your responses have been saved. You can close this window now.</p>' +
      '<p style="text-align:center"><button class="rt-link" id="wd">I want to withdraw my data</button></p><div id="wdmsg" class="rt-small" style="text-align:center"></div>');
    app.querySelector('#wd').addEventListener('click', async function () {
      if (!window.confirm('Withdraw your data from the study?')) return;
      var r = await api('/withdraw', { participant_id: st.pid, group: GROUP }, 2);
      app.querySelector('#wdmsg').textContent = r.ok ? 'Your withdrawal has been recorded.' : 'We could not record this. Please contact the researcher with your code.';
    });
  }

  async function main() {
    try { var resp = await fetch('stimuli.json', { cache: 'no-cache' }); STIM = await resp.json(); }
    catch (e) { stopWith('<p>The task could not be loaded. Please reload the page.</p>'); return; }
    if (!(await welcome())) return;
    st.pid = await askCode(); st.mode = st.pid[0] === 'P' ? 'pilot' : 'main';
    if (st.mode === 'main' && CFG.CONSENT_APPROVED !== true) { stopWith('<p>This study link is not active yet. Please contact the researcher.</p>'); return; }
    var en = await enrol(); if (!en) return;
    st.enrol = en; st.listId = SESSION === 'Immediate' ? en.immediate_list : en.delayed_list; st.form = st.listId[0];
    if (en.withdrawn) { stopWith('<p>This code has been withdrawn from the study.</p>'); return; }
    if ((SESSION === 'Immediate' && en.immediate_complete) || (SESSION === 'Delayed' && en.delayed_complete)) { stopWith('<p>You have already completed this part. Thank you!</p>'); return; }
    st.queue = lsGet(qKey()) || []; st.done = lsGet(dKey()) || {};
    var s = await api('/session/start', Object.assign(ident(), { consent: true }), 3);
    if (!s.ok) { stopWith('<p>We could not start the session' + (s.status === 409 ? ' for this code. Please contact the researcher.' : '. Please reload the page and try again.') + '</p>'); return; }
    if (st.queue.length) scheduleFlush(true);
    var resuming = Object.keys(st.done).some(function (k) { return k.indexOf('_main_') > -1 || k.indexOf('_transfer_') > -1; });
    var timeline = buildTimeline(resuming);
    window.addEventListener('beforeunload', function (e) { if (st.inTask) { e.preventDefault(); e.returnValue = ''; } });
    st.inTask = true;
    var jsPsych = initJsPsych({ display_element: app, on_finish: function () { finalize(); } });
    jsPsych.run(timeline);
  }
  main();
})();
