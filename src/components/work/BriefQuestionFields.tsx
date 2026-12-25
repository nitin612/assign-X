import React from 'react';
import type { CategoryQuestionField } from '../../config/prdCategories';
import { Select } from '../common/Select';
import { BRIEF_FIELD_CLS } from '../../lib/projectForm';

/** Question types that span full row; the rest sit two to a row on wider screens. */
const WIDE_QUESTION_TYPES = new Set<string>(['textarea', 'multi_select', 'text_with_upload', 'yes_upload', 'yes_upload_or_link']);

interface BriefQuestionFieldsProps {
  questions: CategoryQuestionField[];
  answers: Record<string, string | string[]>;
  errors: Record<string, string>;
  onSetAnswer: (key: string, value: string | string[]) => void;
  onToggleMulti: (key: string, option: string) => void;
}

export const BriefQuestionFields: React.FC<BriefQuestionFieldsProps> = ({
  questions,
  answers,
  errors,
  onSetAnswer,
  onToggleMulti,
}) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-5">
    {questions.map((q) => {
      const val = answers[q.key];
      const strVal = typeof val === 'string' ? val : '';
      const arrVal = Array.isArray(val) ? val : [];
      const err = errors[q.key];
      const errId = `q-${q.key}-err`;

      return (
        <div key={q.key} className={`space-y-1.5 ${WIDE_QUESTION_TYPES.has(q.type) ? 'md:col-span-2' : ''}`}>
          <label htmlFor={`q-${q.key}`} className="block text-sm font-semibold text-slate-900 dark:text-white">
            {q.label} {q.required && <span className="text-rose-600">*</span>}
          </label>
          {q.helpText && <p className="text-xs text-slate-500 dark:text-zinc-400">{q.helpText}</p>}

          {q.type === 'select' && (
            <Select
              id={`q-${q.key}`}
              value={strVal}
              onChange={(v) => onSetAnswer(q.key, v)}
              invalid={Boolean(err)}
              aria-describedby={err ? errId : undefined}
              placeholder="Select an option"
              options={[{ value: '', label: 'Select an option' }, ...(q.options ?? []).map((opt) => ({ value: opt, label: opt }))]}
            />
          )}

          {q.type === 'multi_select' && (
            <div id={`q-${q.key}`} className="flex flex-wrap gap-2" role="group" aria-label={q.label}>
              {(q.options ?? []).map((opt) => {
                const selected = arrVal.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onToggleMulti(q.key, opt)}
                    aria-pressed={selected}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#EE6B50] border-[#EE6B50] text-white'
                        : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 hover:border-slate-400'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {(q.type === 'yes_no' || q.type === 'yes_no_unsure') && (
            <div id={`q-${q.key}`} className="flex flex-wrap gap-2" role="group" aria-label={q.label}>
              {(q.type === 'yes_no' ? ['Yes', 'No'] : ['Yes', 'No', 'Not sure']).map((opt) => {
                const selected = strVal === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onSetAnswer(q.key, opt)}
                    aria-pressed={selected}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                        : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {q.type === 'yes_upload' && (
            <div className="space-y-2">
              <div id={`q-${q.key}`} className="flex flex-wrap gap-2">
                {['Yes', 'No'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onSetAnswer(q.key, opt)}
                    aria-pressed={strVal === opt}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                      strVal === opt
                        ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                        : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {strVal === 'Yes' && (
                <p className="text-xs text-slate-600 dark:text-zinc-400">
                  Attach your file in the reference files box below.
                </p>
              )}
            </div>
          )}

          {q.type === 'yes_upload_or_link' && (
            <div className="space-y-2.5">
              <div id={`q-${q.key}`} className="flex flex-wrap gap-2">
                {(q.options ?? ['Yes', 'No, we need to source it']).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onSetAnswer(q.key, opt)}
                    aria-pressed={strVal === opt}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                      strVal === opt
                        ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                        : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {strVal === 'Yes' && (
                <input
                  type="url"
                  value={typeof answers[`${q.key}__link`] === 'string' ? (answers[`${q.key}__link`] as string) : ''}
                  onChange={(e) => onSetAnswer(`${q.key}__link`, e.target.value)}
                  placeholder="Paste a Drive/Dropbox link or attach files below"
                  className={BRIEF_FIELD_CLS(false)}
                />
              )}
            </div>
          )}

          {(q.type === 'text' || q.type === 'url' || q.type === 'number' || q.type === 'text_with_upload') && (
            <>
              <input
                id={`q-${q.key}`}
                type={q.type === 'number' ? 'number' : q.type === 'url' ? 'url' : 'text'}
                min={q.min}
                maxLength={q.maxLength}
                value={strVal}
                onChange={(e) => onSetAnswer(q.key, e.target.value)}
                placeholder={q.placeholder}
                aria-invalid={err ? 'true' : undefined}
                aria-describedby={err ? errId : undefined}
                className={BRIEF_FIELD_CLS(Boolean(err))}
              />
              {q.type === 'text_with_upload' && (
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  You can also attach reference files in the upload section below.
                </p>
              )}
            </>
          )}

          {q.type === 'textarea' && (
            <textarea
              id={`q-${q.key}`}
              rows={4}
              maxLength={q.maxLength}
              value={strVal}
              onChange={(e) => onSetAnswer(q.key, e.target.value)}
              placeholder={q.placeholder}
              aria-invalid={err ? 'true' : undefined}
              aria-describedby={err ? errId : undefined}
              className={BRIEF_FIELD_CLS(Boolean(err))}
            />
          )}

          {err && (
            <p id={errId} role="alert" aria-live="polite" className="text-xs text-rose-600 dark:text-rose-400">
              {err}
            </p>
          )}
        </div>
      );
    })}
  </div>
);
