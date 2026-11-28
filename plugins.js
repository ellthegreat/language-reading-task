// plugins.js - two jsPsych 7 plugins.
// item-trial: sentence screen -> (space / Continue) -> question -> (F=Yes / J=No / tap) -> blank (or practice feedback).
//   Reading time = sentence onset -> continue response.  Decision RT = question onset -> answer.
//   Onsets are taken in a requestAnimationFrame callback (first frame after the DOM update); response times use
//   event.timeStamp (same clock as performance.now()).  Physical key codes are used so Persian keyboard layouts work.
// info-screen: HTML + button (or Space).

var jsPsychItemTrial = (function (jspsych) {
  'use strict';
  var PT = jspsych && jspsych.ParameterType ? jspsych.ParameterType : null;
  var info = {
    name: 'item-trial',
    parameters: PT ? {
      item: { type: PT.OBJECT, default: undefined },
      touch: { type: PT.BOOL, default: false },
      feedback: { type: PT.BOOL, default: false },
      blank_ms: { type: PT.INT, default: 1000 },
      feedback_ms: { type: PT.INT, default: 1000 },
      lock_ms: { type: PT.INT, default: 150 }
    } : {}
  };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function evTime(e) { return (e && typeof e.timeStamp === 'number' && e.timeStamp > 0 && e.timeStamp < 1e11) ? e.timeStamp : performance.now(); }

  function ItemTrialPlugin(jsPsych) { this.jsPsych = jsPsych; }
  ItemTrialPlugin.info = info;
  ItemTrialPlugin.prototype.trial = function (el, trial) {
    var self = this;
    var item = trial.item, touch = !!trial.touch;
    var stage = 'wait_sentence';
    var onset = null, qOnset = null, onsetISO = null, qOnsetISO = null;
    var res = { reading_time_ms: null, decision_rt_ms: null, response: null, accuracy: null, sentence_input: null, response_input: null,
                timestamp_utc: null, question_onset_utc: null, response_utc: null, blur_count: 0 };
    var timers = [];

    el.innerHTML = '<div class="rt-wrap"><div class="rt-sentence">' + esc(item.sentence) + '</div>' +
      '<div class="rt-actions"><button type="button" class="rt-btn" data-act="continue">Continue</button></div>' +
      '<div class="rt-hint">' + (touch ? '' : 'Press SPACE when you have finished reading') + '</div></div>';

    function cleanup() {
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onBlur);
      timers.forEach(clearTimeout);
    }
    function onBlur() { res.blur_count++; }
    window.addEventListener('blur', onBlur);

    requestAnimationFrame(function () { onset = performance.now(); onsetISO = new Date().toISOString(); stage = 'sentence'; });

    function endSentence(ts, input) {
      if (stage !== 'sentence') return;           // blocks double responses
      stage = 'transition';
      res.reading_time_ms = Math.round((ts - onset) * 10) / 10;
      res.sentence_input = input; res.timestamp_utc = onsetISO;
      el.innerHTML = '<div class="rt-wrap"><div class="rt-question">' + esc(item.question) + '</div>' +
        '<div class="rt-actions rt-yn"><button type="button" class="rt-btn" data-ans="Yes">Yes' + (touch ? '' : ' (F)') + '</button>' +
        '<button type="button" class="rt-btn" data-ans="No">No' + (touch ? '' : ' (J)') + '</button></div></div>';
      requestAnimationFrame(function () { qOnset = performance.now(); qOnsetISO = new Date().toISOString(); stage = 'question'; });
      bindButtons();
    }
    function answer(val, ts, input) {
      if (stage !== 'question') return;
      if (ts - qOnset < trial.lock_ms) return;     // ignore carry-over presses right after question onset
      stage = 'done';
      res.decision_rt_ms = Math.round((ts - qOnset) * 10) / 10;
      res.response = val; res.response_input = input; res.response_utc = new Date().toISOString();
      res.question_onset_utc = qOnsetISO;
      res.accuracy = (val === item.correct) ? 1 : 0;
      document.removeEventListener('keydown', onKey, true);
      if (trial.feedback) {
        el.innerHTML = '<div class="rt-wrap"><div class="rt-feedback ' + (res.accuracy ? 'ok' : 'no') + '">' + (res.accuracy ? 'Correct' : 'Incorrect') + '</div></div>';
        timers.push(setTimeout(finish, trial.feedback_ms));
      } else {
        el.innerHTML = '<div class="rt-wrap"></div>';
        timers.push(setTimeout(finish, trial.blank_ms));
      }
    }
    function finish() {
      cleanup();
      var modality = (res.sentence_input === 'key' && res.response_input.indexOf('Key') === 0) ? 'keyboard'
        : (res.sentence_input === 'pointer' && res.response_input === 'pointer') ? 'pointer' : 'mixed';
      self.jsPsych.finishTrial({
        item_id: item.item_id, reading_time_ms: res.reading_time_ms, decision_rt_ms: res.decision_rt_ms, response: res.response,
        accuracy: res.accuracy, timestamp_utc: res.timestamp_utc, question_onset_utc: res.question_onset_utc, response_utc: res.response_utc,
        input_modality: modality, response_input: res.response_input, blur_count: res.blur_count
      });
    }
    function onKey(e) {
      if (e.repeat) return;
      if (e.code === 'Space') { if (stage === 'sentence') { e.preventDefault(); endSentence(evTime(e), 'key'); } else if (stage !== 'wait_sentence') { e.preventDefault(); } return; }
      if (stage === 'question') {
        if (e.code === 'KeyF') answer('Yes', evTime(e), 'KeyF');
        else if (e.code === 'KeyJ') answer('No', evTime(e), 'KeyJ');
      }
    }
    document.addEventListener('keydown', onKey, true);
    function bindButtons() {
      var btns = el.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('pointerdown', function (e) {
          e.preventDefault();
          var act = this.getAttribute('data-act'), ans = this.getAttribute('data-ans');
          if (act === 'continue') endSentence(evTime(e), 'pointer');
          else if (ans) answer(ans, evTime(e), 'pointer');
        });
      }
    }
    bindButtons();
  };
  return ItemTrialPlugin;
})(typeof jsPsychModule !== 'undefined' ? jsPsychModule : null);

var jsPsychInfoScreen = (function (jspsych) {
  'use strict';
  var PT = jspsych && jspsych.ParameterType ? jspsych.ParameterType : null;
  var info = {
    name: 'info-screen',
    parameters: PT ? {
      html: { type: PT.HTML_STRING, default: '' },
      button_label: { type: PT.STRING, default: 'Continue' },
      allow_space: { type: PT.BOOL, default: true },
      touch: { type: PT.BOOL, default: false }
    } : {}
  };
  function InfoScreenPlugin(jsPsych) { this.jsPsych = jsPsych; }
  InfoScreenPlugin.info = info;
  InfoScreenPlugin.prototype.trial = function (el, trial) {
    var self = this, done = false, t0 = performance.now();
    el.innerHTML = '<div class="rt-wrap rt-info">' + trial.html + '<div class="rt-actions"><button type="button" class="rt-btn">' + trial.button_label + '</button></div>' +
      ((trial.allow_space && !trial.touch) ? '<div class="rt-hint">or press SPACE</div>' : '') + '</div>';
    function end() {
      if (done) return; done = true;
      document.removeEventListener('keydown', onKey, true);
      self.jsPsych.finishTrial({ screen_ms: Math.round(performance.now() - t0) });
    }
    function onKey(e) { if (e.code === 'Space' && !e.repeat && trial.allow_space) { e.preventDefault(); end(); } }
    document.addEventListener('keydown', onKey, true);
    el.querySelector('button').addEventListener('pointerdown', function (e) { e.preventDefault(); end(); });
  };
  return InfoScreenPlugin;
})(typeof jsPsychModule !== 'undefined' ? jsPsychModule : null);
