/*
 * Jadval Studio v2 — Persian bank adapter and crossword geometry core.
 * Pure, deterministic and offline. No storage, network, publishing or bank writes.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.JadvalEngineV2Core = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PERSIAN_LETTERS = /^[آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیؤئء]+$/u;
  const APPROVED_LICENSES = new Set([
    'author-original',
    'public-domain',
    'permission-granted',
    'licensed-content'
  ]);
  const DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

  const first = (row, keys) => {
    for (const key of keys) {
      if (row && row[key] !== undefined && row[key] !== null && row[key] !== '') {
        return row[key];
      }
    }
    return '';
  };

  const text = value => String(value === undefined || value === null ? '' : value).trim();

  function normalizeAnswer(value) {
    return text(value)
      .normalize('NFKC')
      .replace(/[يى]/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/ـ/g, '')
      .replace(/[\u064b-\u065f\u0670]/g, '')
      .replace(/[\s\u200c\u200d\-‐‑‒–—]/g, '');
  }

  function answerLength(value) {
    return Array.from(normalizeAnswer(value)).length;
  }

  function isValidAnswer(value) {
    return PERSIAN_LETTERS.test(normalizeAnswer(value));
  }

  function truthyReview(value) {
    if (value === true || value === 1) return true;
    const v = text(value).toLowerCase();
    return ['true', '1', 'yes', 'approved', 'reviewed', 'تأییدشده', 'تاییدشده', 'تأیید شده', 'تایید شده'].includes(v);
  }

  function normalizeTopic(value) {
    return text(value).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک')
      .replace(/ـ/g,'').replace(/[\u064b-\u065f\u0670]/g,'')
      .replace(/[\s\u200c\u200d]+/g,' ').trim().toLowerCase();
  }
  function topicsFor(row) {
    const tags=[row?.category,row?.topic,row?.['دسته'],
      ...(Array.isArray(row?.topics)?row.topics:[]),
      ...(Array.isArray(row?.legacy?.topics)?row.legacy.topics:[])];
    return [...new Set(tags.filter(x=>typeof x==='string').map(normalizeTopic)
      .filter(x=>x&&!['عمومی','دسته بندی نشده','سایر','unknown'].includes(x)))].sort();
  }
  function normalizeBankRecord(row) {
    const answer = normalizeAnswer(first(row, ['answer', 'normalizedAnswer', 'answer_normalized', 'پاسخ نرمال']));
    const clue = text(first(row, ['clue', 'question', 'سرنخ']));
    const sourceUrl = text(first(row, ['sourceUrl', 'source_url', 'پیوند منبع']));
    const sourceCitation = text(first(row, ['source', 'sourceCitation', 'source_citation', 'منبع']));
    const sourceId = text(first(row, ['sourceId', 'source_id', 'شناسه منبع']));
    const license = text(first(row, ['license', 'licence', 'مجوز']));
    const category = text(first(row, ['category', 'topic', 'دسته']));
    const difficulty = text(first(row, ['difficulty', 'دشواری', 'درجه دشواری'])).toLowerCase();
    const reviewer = text(first(row, ['reviewer', 'reviewedBy', 'reviewed_by', 'بازبین']));
    const reviewedAt = text(first(row, ['reviewedAt', 'reviewed_at', 'تاریخ بررسی']));
    const evidence = first(row, ['evidenceVerified', 'evidence_verified', 'تأیید مستند']);
    const status = text(first(row, ['status', 'وضعیت']));
    const displayAnswer = text(first(row, ['displayAnswer', 'answerDisplay', 'پاسخ نمایشی'])) || answer;
    const id = text(first(row, ['id', 'entryId', 'entry_id', 'شناسه']));
    const explicitReviewed = first(row, ['reviewed', 'isReviewed', 'is_reviewed']);

    return {
      id,
      answer,
      displayAnswer,
      length: Array.from(answer).length,
      clue,
      category,
      topics: topicsFor(row),
      difficulty,
      status,
      recordType: text(first(row, ['recordType', 'record_type', 'نوع رکورد'])),
      sourceId,
      sourceUrl,
      sourceCitation,
      license,
      evidenceVerified: truthyReview(evidence),
      reviewed: truthyReview(explicitReviewed) || truthyReview(status),
      reviewer,
      reviewedAt,
      editorNote: text(first(row, ['editorNote', 'editor_note', 'یادداشت سردبیر']))
    };
  }

  function reviewReasons(record, options) {
    const opts = Object.assign({ minLength: 3, maxLength: 15 }, options || {});
    const row = record && Object.prototype.hasOwnProperty.call(record, 'answer') &&
      Object.prototype.hasOwnProperty.call(record, 'displayAnswer')
      ? record : normalizeBankRecord(record);
    const reasons = [];

    if (!row.answer) reasons.push('answer-missing');
    else if (!isValidAnswer(row.answer)) reasons.push('answer-characters');
    if (row.length < opts.minLength) reasons.push('answer-too-short');
    if (row.length > opts.maxLength) reasons.push('answer-too-long');
    if (row.clue.length < 3) reasons.push('clue-missing');
    if (!row.reviewed) reasons.push('not-reviewed');
    if (!row.evidenceVerified) reasons.push('evidence-unverified');
    if (!row.sourceUrl && row.sourceCitation.length < 14) reasons.push('source-missing');
    if (!APPROVED_LICENSES.has(row.license)) reasons.push('license-unapproved');
    if (!row.category || ['عمومی', 'دسته‌بندی‌نشده', 'سایر', 'unknown'].includes(row.category)) {
      reasons.push('category-missing');
    }
    if (!DIFFICULTIES.has(row.difficulty)) reasons.push('difficulty-invalid');
    if (!row.reviewer) reasons.push('reviewer-missing');

    return reasons;
  }

  function classifyRecord(input, options) {
    const row = normalizeBankRecord(input);
    const structural = !!row.answer && isValidAnswer(row.answer) &&
      row.length >= ((options && options.minLength) || 3) &&
      row.length <= ((options && options.maxLength) || 15);
    if (!structural) return { record: row, status: 'rejected', reasons: reviewReasons(row, options) };
    if (row.clue.length < 3) return { record: row, status: 'lexicon-only', reasons: ['clue-missing'] };
    const reasons = reviewReasons(row, options);
    return { record: row, status: reasons.length ? 'candidate' : 'approved', reasons };
  }

  function inspectBank(rows, options) {
    const opts = Object.assign({ minLength: 3, maxLength: 15 }, options || {});
    const data = Array.isArray(rows) ? rows : [];
    const byLength = {};
    const statuses = { approved: 0, candidate: 0, 'lexicon-only': 0, rejected: 0 };
    const reasonCounts = {};
    const uniqueAnswers = new Set();
    const answerCounts = new Map();
    let withClue = 0;

    for (let n = opts.minLength; n <= opts.maxLength; n++) byLength[n] = 0;
    for (const input of data) {
      const item = classifyRecord(input, opts);
      statuses[item.status]++;
      if (item.record.answer && isValidAnswer(item.record.answer)) {
        uniqueAnswers.add(item.record.answer);
        answerCounts.set(item.record.answer, (answerCounts.get(item.record.answer) || 0) + 1);
        if (item.record.length >= opts.minLength && item.record.length <= opts.maxLength) {
          byLength[item.record.length]++;
        }
      }
      if (item.record.clue.length >= 3) withClue++;
      for (const reason of item.reasons) reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
    }

    return {
      rawCount: data.length,
      uniqueAnswers: uniqueAnswers.size,
      duplicateAnswerRecords: [...answerCounts.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0),
      recordsWithClue: withClue,
      recordsWithoutClue: data.length - withClue,
      statuses,
      byLength,
      reasonCounts,
      publishReadyCount: statuses.approved
    };
  }

  function buildCandidatePool(rows, options) {
    const opts = Object.assign({ mode: 'approved', minLength: 3, maxLength: 15 }, options || {});
    if (!['approved', 'draft'].includes(opts.mode)) throw new Error('mode must be approved or draft');

    const grouped = new Map();
    const excluded = [];
    for (const input of Array.isArray(rows) ? rows : []) {
      const item = classifyRecord(input, opts);
      const canUse = item.status === 'approved' ||
        (opts.mode === 'draft' && item.status === 'candidate');
      if (!canUse) {
        excluded.push({ id: item.record.id, answer: item.record.answer, status: item.status, reasons: item.reasons });
        continue;
      }
      const key = item.record.answer;
      if (!grouped.has(key)) {
        grouped.set(key, {
          answer: key,
          displayAnswer: item.record.displayAnswer,
          length: item.record.length,
          clues: [],
          recordIds: [],
          publishable: item.status === 'approved'
        });
      }
      const target = grouped.get(key);
      if (item.record.clue && !target.clues.some(x => x.text === item.record.clue)) {
        target.clues.push({
          text: item.record.clue,
          sourceId: item.record.sourceId,
          sourceUrl: item.record.sourceUrl,
          license: item.record.license,
          reviewed: item.record.reviewed,
          evidenceVerified: item.record.evidenceVerified,
          reviewer: item.record.reviewer
        });
      }
      if (item.record.id) target.recordIds.push(item.record.id);
      target.publishable = target.publishable || item.status === 'approved';
    }

    const entries = [...grouped.values()].sort((a, b) => a.length - b.length || a.answer.localeCompare(b.answer, 'fa'));
    return {
      mode: opts.mode,
      entries,
      excluded,
      uniqueAnswerCount: entries.length,
      clueCount: entries.reduce((sum, item) => sum + item.clues.length, 0),
      publishable: opts.mode === 'approved' && entries.length > 0 && entries.every(item => item.publishable)
    };
  }

  function normalizeMask(mask) {
    if (!Array.isArray(mask) || mask.length < 1 ||
        !mask.every(row => Array.isArray(row) && row.length === mask.length)) {
      throw new Error('mask must be a non-empty square matrix');
    }
    for (const row of mask) {
      for (const cell of row) {
        if (![true, false, '#', '.', 1, 0].includes(cell)) {
          throw new Error('mask cells must be booleans, #, ., 1 or 0');
        }
      }
    }
    return mask.map(row => row.map(cell => cell === true || cell === '#' || cell === 1));
  }

  function extractSlots(inputMask) {
    const mask = normalizeMask(inputMask);
    const n = mask.length;
    const slots = [];

    for (let r = 0; r < n; r++) {
      let c = n - 1;
      let withinLine = 0;
      while (c >= 0) {
        if (mask[r][c]) { c--; continue; }
        const cells = [];
        while (c >= 0 && !mask[r][c]) cells.push([r, c--]);
        withinLine++;
        slots.push({
          id: `A${r + 1}.${withinLine}`, 
          direction: 'across',
          group: r + 1,
          sequence: withinLine,
          cells,
          length: cells.length
        });
      }
    }

    for (let c = n - 1; c >= 0; c--) {
      let r = 0;
      let withinLine = 0;
      while (r < n) {
        if (mask[r][c]) { r++; continue; }
        const cells = [];
        while (r < n && !mask[r][c]) cells.push([r++, c]);
        withinLine++;
        slots.push({
          id: `D${n - c}.${withinLine}`,
          direction: 'down',
          group: n - c,
          sequence: withinLine,
          cells,
          length: cells.length
        });
      }
    }
    return slots;
  }

  function inspectMask(mask, rows, options) {
    const opts = Object.assign({ minLength: 3, maxLength: 15, mode: 'draft' }, options || {});
    const normalizedMask = normalizeMask(mask);
    const slots = extractSlots(normalizedMask);
    const pool = buildCandidatePool(rows, opts);
    const availableLengths = new Set(pool.entries.map(entry => entry.length));
    const lengthCounts = {};
    for (const slot of slots) lengthCounts[slot.length] = (lengthCounts[slot.length] || 0) + 1;
    const shortSlots = slots.filter(slot => slot.length < opts.minLength);
    const missingLengths = [...new Set(slots.filter(slot => !availableLengths.has(slot.length)).map(slot => slot.length))].sort((a, b) => a - b);
    return {
      size: normalizedMask.length,
      slotCount: slots.length,
      slots,
      lengthCounts,
      shortSlots,
      missingLengths,
      candidateAnswerCount: pool.uniqueAnswerCount,
      publishableAnswerCount: pool.entries.filter(entry => entry.publishable).length,
      draftOnly: pool.mode === 'draft',
      lengthCoveragePassed: !shortSlots.length && !missingLengths.length,
      requiresFullSolverAudit: true,
      publishable: false
    };
  }

  return Object.freeze({
    normalizeAnswer,
    normalizeTopic,
    topicsFor,
    answerLength,
    isValidAnswer,
    normalizeBankRecord,
    reviewReasons,
    classifyRecord,
    inspectBank,
    buildCandidatePool,
    normalizeMask,
    extractSlots,
    inspectMask,
    approvedLicenses: [...APPROVED_LICENSES],
    difficulties: [...DIFFICULTIES]
  });
});
