import { studyReport, type Family, type Kid, type StudyReport } from '@kg/core';
import { kidView, localDay } from './store.ts';

const DAY = 86_400_000;

/** 最近几天的学习情况，只算页面上正在看的学科 */
export function reportOf(kid: Kid, family: Family, length: number): StudyReport {
  const now = Date.now();
  const range = (from: number) => Array.from({ length }, (_, i) => localDay(now - (from + length - 1 - i) * DAY));
  return studyReport({
    events: family.events.filter((one) => one.kid === kid.id),
    mistakes: family.mistakes.filter((one) => one.kid === kid.id),
    view: kidView(kid), days: range(0), before: range(length), dayOf: localDay,
  });
}
