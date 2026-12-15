const assert = require('node:assert/strict');
const Core = require('../engine-v2-core.js');

// Persian normalization: normalize Arabic yeh/kaf and spacing, but preserve distinct letters.
assert.equal(Core.normalizeAnswer('كِتاب‌خانه'), 'کتابخانه');
assert.equal(Core.normalizeAnswer('آذر ـ بایجان'), 'آذربایجان');
assert.equal(Core.normalizeAnswer('أمل'), 'أمل', 'Hamza-bearing alef must not be silently folded');
assert.equal(Core.normalizeAnswer('مدرسة'), 'مدرسة', 'Teh marbuta must not be silently folded');
assert.equal(Core.answerLength('کتاب‌خانه'), 8);
assert.equal(Core.isValidAnswer('شیراز'), true);
assert.equal(Core.isValidAnswer('New York'), false);

const sheetCandidate = {
  'شناسه': 'candidate-01',
  'پاسخ نرمال': 'شیراز',
  'پاسخ نمایشی': 'شیراز',
  'تعداد حروف': 5,
  'سرنخ': 'مرکز استان فارس',
  'دسته': 'جغرافیا',
  'درجه دشواری': 'unknown',
  'وضعیت': 'در انتظار بررسی',
  'شناسه منبع': 'editorial-original-v1',
  'پیوند منبع': '',
  'مجوز': 'internal-original',
  'تأیید مستند': 'راستی‌آزمایی نشده'
};
const normalized = Core.normalizeBankRecord(sheetCandidate);
assert.equal(normalized.answer, 'شیراز');
assert.equal(normalized.clue, 'مرکز استان فارس');
assert.equal(normalized.reviewed, false);
assert.equal(Core.classifyRecord(sheetCandidate).status, 'candidate');

const lexiconOnly = { id: 'word-01', answer: 'مازندران', clue: '' };
assert.equal(Core.classifyRecord(lexiconOnly).status, 'lexicon-only');
assert.equal(Core.buildCandidatePool([lexiconOnly], { mode: 'draft' }).uniqueAnswerCount, 0,
  'Words without clues must never enter a solver pool');

const approved = {
  id: 'approved-01', answer: 'شیراز', displayAnswer: 'شیراز', clue: 'مرکز استان فارس',
  category: 'جغرافیا', difficulty: 'easy', reviewed: true, evidenceVerified: true,
  sourceUrl: 'https://example.org/dictionary/shiraz', license: 'author-original',
  reviewer: 'editor'
};
assert.equal(Core.classifyRecord(approved).status, 'approved');
const strictPool = Core.buildCandidatePool([approved]);
assert.equal(strictPool.uniqueAnswerCount, 1);
assert.equal(strictPool.publishable, true);

const draftPool = Core.buildCandidatePool([sheetCandidate], { mode: 'draft' });
assert.equal(draftPool.uniqueAnswerCount, 1);
assert.equal(draftPool.publishable, false, 'Draft bank data must never be labelled publishable');

const duplicates = [
  approved,
  { ...approved, id: 'approved-02', clue: 'شهر شعر و باغ‌های ایرانی' }
];
const grouped = Core.buildCandidatePool(duplicates);
assert.equal(grouped.uniqueAnswerCount, 1);
assert.equal(grouped.clueCount, 2, 'Multiple clues for one answer must be retained as alternatives');

const mask = [
  [false, false, false],
  [false, true, false],
  [false, false, false]
];
const slots = Core.extractSlots(mask);
const firstAcross = slots.find(slot => slot.direction === 'across' && slot.group === 1);
assert.deepEqual(firstAcross.cells, [[0, 2], [0, 1], [0, 0]], 'Across answers must read right to left');
assert.equal(firstAcross.id, 'A1.1');
const firstDown = slots.find(slot => slot.direction === 'down' && slot.group === 1);
assert.deepEqual(firstDown.cells, [[0, 2], [1, 2], [2, 2]], 'Down answers must read top to bottom');
assert.equal(firstDown.id, 'D1.1');
assert.throws(() => Core.extractSlots([[false, true], [false]]), /square matrix/);
assert.throws(() => Core.extractSlots([[false, 'x'], [false, false]]), /mask cells/);

const maskReport = Core.inspectMask(mask, [approved], { mode: 'approved' });
assert.equal(maskReport.size, 3);
assert.equal(maskReport.slotCount, 8);
assert(maskReport.shortSlots.length > 0);
assert(maskReport.missingLengths.includes(1));
assert.equal(maskReport.publishable, false);
const threeLetterApproved = {
  ...approved, id: 'approved-3', answer: 'بار', displayAnswer: 'بار', clue: 'میوه‌ای گرمسیری'
};
const lengthOnlyMask = Core.inspectMask([
  [false, false, false],
  [false, false, false],
  [false, false, false]
], [threeLetterApproved], { mode: 'approved' });
assert.equal(lengthOnlyMask.lengthCoveragePassed, true);
assert.equal(lengthOnlyMask.requiresFullSolverAudit, true);
assert.equal(lengthOnlyMask.publishable, false,
  'Length coverage alone must never authorize publication');

const bankReport = Core.inspectBank([approved, sheetCandidate, lexiconOnly]);
assert.equal(bankReport.rawCount, 3);
assert.equal(bankReport.publishReadyCount, 1);
assert.equal(bankReport.recordsWithClue, 2);
assert.equal(bankReport.recordsWithoutClue, 1);
assert.equal(bankReport.uniqueAnswers, 2);

console.log('Jadval Engine v2 core: Persian bank normalization, eligibility, alternatives and RTL geometry passed.');
